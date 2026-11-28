import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient } from '@supabase/supabase-js'
import { emptyClub, type Club, type DateRange, type Session } from '../domain/model'
import { filterSessions, playerStats, type PlayerStats } from '../domain/stats'
import { readBackup } from '../domain/backup'

const url=import.meta.env.VITE_SUPABASE_URL?.trim()
const key=import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || import.meta.env.VITE_SUPABASE_ANON_KEY?.trim()
const adminEmail=import.meta.env.VITE_ADMIN_EMAIL?.trim()
const cloudExpected=import.meta.env.VITE_REQUIRE_SUPABASE==='true' || !!(url||key)
const supabase=url&&key?createClient(url,key,{auth:{detectSessionInUrl:false}}):null
// Keep guest reads anonymous even while an administrator session is being restored or cleared.
const publicClient=url&&key?createClient(url,key,{accessToken:async()=>null}):null
const localKey='river-club-v1'

type AdminState={club:Club; revision:number; userId:string}
type Snapshot={club:Club; role:'guest'; revision:null}|{club:Club; role:'admin'; revision:number}
type Context={
  club:Club; range:DateRange; setRange:(range:DateRange)=>void; sessions:Session[]; roster:PlayerStats[]
  canEdit:boolean; save:(club:Club)=>Promise<void>; cloud:boolean; busy:boolean
  canSignIn:boolean; signIn:(password:string)=>Promise<void>; signOut:()=>Promise<void>
}
const ClubContext=createContext<Context|null>(null)
export const useClub=()=>useContext(ClubContext)!

async function readCloudClub(client: NonNullable<typeof supabase>):Promise<Snapshot> {
  const {data,error}=await client.rpc('read_club')
  if(error) throw Error(error.message)
  if(!data || (data.role!=='guest' && data.role!=='admin')) throw Error('Apply the River public-read migration in Supabase.')
  const club=readBackup(JSON.stringify(data.club))
  if(data.role==='guest') return {club,role:'guest',revision:null}
  if(!Number.isSafeInteger(data.revision)) throw Error('Supabase returned an invalid club revision.')
  return {club,role:'admin',revision:data.revision}
}

async function readLocalClub(signal?:AbortSignal) {
  if(cloudExpected) throw Error('Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY), then restart Vite or rebuild the deployment.')
  const cached=localStorage.getItem(localKey)
  if(cached) return readBackup(cached)
  if(import.meta.env.DEV) {
    const response=await fetch('/local-history',{signal})
    if(response.ok) return readBackup(await response.text())
  }
  return emptyClub
}

export function ClubProvider({children}:{children:ReactNode}) {
  const [guest,setGuest]=useState<Club|null>(null)
  const [admin,setAdmin]=useState<AdminState|null>(null)
  const [userId,setUserId]=useState<string|null>(null)
  const [range,setRange]=useState<DateRange>({preset:'all'})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const initialRange=useRef(false)
  const saving=useRef(false)
  const signingIn=useRef(false)
  const currentUser=useRef<string|null>(null)
  const access=useRef<AdminState|null>(null)
  const guestRead=useRef(0)

  const setClubRange=useCallback((club:Club)=>{
    if(initialRange.current) return
    initialRange.current=true
    setRange(club.settings.range)
  },[])
  const changeUser=useCallback((id:string|null)=>{
    if(currentUser.current===id) return
    currentUser.current=id
    access.current=null
    setAdmin(null)
    setUserId(id)
  },[])
  const loadGuest=useCallback(async(signal?:AbortSignal)=>{
    const request=++guestRead.current
    try {
      const result=publicClient ? await readCloudClub(publicClient) : null
      if(result && result.role!=='guest') throw Error('Supabase returned an unexpected guest access state.')
      const club=result?.club??await readLocalClub(signal)
      if(signal?.aborted||request!==guestRead.current) return
      setClubRange(club)
      setGuest(club)
      setError('')
    } catch(e) {
      if(!signal?.aborted&&request===guestRead.current) setError((e as Error).message)
    }
  },[setClubRange])
  const setAdminAccess=useCallback((snapshot:Extract<Snapshot,{role:'admin'}>,id:string)=>{
    if(currentUser.current!==id) return
    const authorized={club:snapshot.club,revision:snapshot.revision,userId:id}
    access.current=authorized
    setClubRange(authorized.club)
    setAdmin(authorized)
  },[setClubRange])

  useEffect(()=>{
    const controller=new AbortController()
    void loadGuest(controller.signal)
    return ()=>controller.abort()
  },[loadGuest])
  useEffect(()=>{
    if(!supabase) return
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>changeUser(session?.user.id??null))
    return ()=>subscription.unsubscribe()
  },[changeUser])
  useEffect(()=>{
    if(!supabase||!userId||signingIn.current) return
    let current=true
    readCloudClub(supabase).then(snapshot=>{
      if(current&&snapshot.role==='admin') setAdminAccess(snapshot,userId)
    }).catch(()=>{
      // Guest results stay available when administrator restoration cannot be verified.
    })
    return ()=>{current=false}
  },[userId,setAdminAccess])

  async function signIn(password:string) {
    if(!supabase||!adminEmail) throw Error('Administrator login is not configured.')
    signingIn.current=true
    try {
      const {data,error}=await supabase.auth.signInWithPassword({email:adminEmail,password})
      if(error) {
        if(error.code==='invalid_credentials'||(error.status===400&&error.message==='Invalid login credentials')) throw Error('Incorrect password.')
        if(error.status===429) throw Error('Too many attempts. Wait a moment and try again.')
        throw Error('Sign-in failed. '+error.message)
      }
      const id=data.session?.user.id
      if(!id||currentUser.current!==id) throw Error('Sign-in did not establish a session. Try again.')
      try {
        const snapshot=await readCloudClub(supabase)
        if(snapshot.role!=='admin') throw Error('This account does not have administrator access.')
        if(currentUser.current!==id) throw Error('The session ended. Sign in again.')
        setAdminAccess(snapshot,id)
      } catch(e) {
        if(currentUser.current===id) {
          changeUser(null)
          await supabase.auth.signOut({scope:'local'})
        }
        throw e
      }
    } finally {signingIn.current=false}
  }
  async function signOut() {
    if(!supabase) return
    changeUser(null)
    void loadGuest()
    const {error}=await supabase.auth.signOut({scope:'local'})
    if(error) throw Error('Signed out in this browser. '+error.message)
  }

  const localEditor=import.meta.env.DEV && !cloudExpected
  const canEdit=!!admin||localEditor
  const club=admin?.club??guest??emptyClub
  useEffect(()=>{document.documentElement.dataset.theme=club.settings.theme},[club.settings.theme])
  const sessions=useMemo(()=>filterSessions(club.sessions,range),[club.sessions,range])
  const roster=useMemo(()=>club.players.map(p=>playerStats(p,sessions)),[club.players,sessions])
  async function save(next:Club) {
    const authorization=access.current
    if(!authorization&&!localEditor) throw Error('Administrator access is required.')
    if(saving.current) throw Error('A change is already being saved.')
    saving.current=true
    setBusy(true)
    try {
      const valid=readBackup(JSON.stringify(next))
      if(supabase&&authorization) {
        const {data,error}=await supabase.rpc('write_club',{payload:valid,expected_revision:authorization.revision})
        if(error) {
          if(error.code==='42501'&&access.current===authorization) {
            access.current=null
            setAdmin(null)
            void loadGuest()
          }
          throw Error(error.message)
        }
        if(access.current===authorization) {
          const updated={...authorization,club:valid,revision:data}
          access.current=updated
          setAdmin(updated)
        }
        void loadGuest()
      } else if(localEditor) {
        localStorage.setItem(localKey,JSON.stringify(valid))
        setGuest(valid)
      }
    } finally {saving.current=false;setBusy(false)}
  }
  if(!guest&&!admin&&error) return <div className="auth-screen"><main className="panel auth-panel"><h1>Club unavailable</h1><p role="alert">{error}</p><button className="button" onClick={()=>void loadGuest()}>Retry</button></main></div>
  if(!guest&&!admin) return <div className="auth-screen" role="status"><div className="panel auth-panel"><img src="/river.svg" alt="" width="48"/><p>Loading the club…</p><div className="skeleton"/><div className="skeleton"/></div></div>
  return <ClubContext.Provider value={{club,range,setRange,sessions,roster,canEdit,save,cloud:!!supabase,busy,canSignIn:!!(supabase&&adminEmail),signIn,signOut}}>{children}</ClubContext.Provider>
}
