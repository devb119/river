import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient, type Session as AuthSession } from '@supabase/supabase-js'
import { emptyClub, type Club, type DateRange, type Session } from '../domain/model'
import { filterSessions, playerStats, type PlayerStats } from '../domain/stats'
import { readBackup } from '../domain/backup'

const url=import.meta.env.VITE_SUPABASE_URL
const key=import.meta.env.VITE_SUPABASE_ANON_KEY
const cloudExpected=import.meta.env.VITE_REQUIRE_SUPABASE==='true' || !!(url||key)
export const supabase=url&&key?createClient(url,key,{auth:{detectSessionInUrl:true}}):null
const localKey='river-club-v1'
type State={club:Club; role:'admin'|'member'|null; revision:number}
type Context={club:Club; range:DateRange; setRange:(range:DateRange)=>void; sessions:Session[]; roster:PlayerStats[]; canEdit:boolean; save:(club:Club)=>Promise<void>; cloud:boolean; email?:string; busy:boolean}
const ClubContext=createContext<Context|null>(null)
export const useClub=()=>useContext(ClubContext)!

function Login() {
  const [email,setEmail]=useState('')
  const [notice,setNotice]=useState('')
  const [busy,setBusy]=useState(false)
  return <div className="auth-screen"><main className="panel auth-panel"><img src="/river.svg" alt="" width="60"/><p className="eyebrow">PRIVATE POKER CLUB</p><h1>The River</h1><p className="muted">Sign in with your invited email address.</p>
    <form onSubmit={async e=>{e.preventDefault();setBusy(true);try {const {error}=await supabase!.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:location.origin}});setNotice(error?.message??'Check your inbox for the sign-in link.')} catch(error) {setNotice((error as Error).message)} finally {setBusy(false)}}}>
      <label>Email address<input value={email} type="email" required onChange={e=>setEmail(e.target.value)} placeholder="name@example.com"/></label><button className="button primary" disabled={busy}>{busy?'Sending…':'Email me a sign-in link'}</button>
    </form>{notice&&<p role="status">{notice}</p>}</main></div>
}
export function ClubProvider({children}:{children:ReactNode}) {
  const [active,setActive]=useState<State|null>(null)
  const [auth,setAuth]=useState<AuthSession|null|undefined>(undefined)
  const [range,setRange]=useState<DateRange>({preset:'all'})
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const saving=useRef(false)

  useEffect(()=>{
    if(!supabase) return
    const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>setAuth(session))
    return ()=>subscription.unsubscribe()
  },[])
  const loadClub=useCallback(async()=>{
    if(supabase) {
      const {data,error}=await supabase.rpc('read_club')
      if(error) throw Error(error.message)
      if(!data || !['admin','member'].includes(data.role)) return {club:emptyClub,role:null,revision:0} as State
      return {...data,club:readBackup(JSON.stringify(data.club))} as State
    }
    if(cloudExpected) throw Error('Supabase URL and publishable key are required for this deployment.')
    const cached=localStorage.getItem(localKey)
    if(cached) return {club:readBackup(cached),role:'admin',revision:0} as State
    if(import.meta.env.DEV) {
      const response=await fetch('/local-history')
      if(response.ok) return {club:readBackup(await response.text()),role:'admin',revision:0} as State
    }
    return {club:emptyClub,role:'admin',revision:0} as State
  },[])
  const authId=auth?.user.id
  useEffect(()=>{
    if(supabase&&!authId) {setActive(null);return}
    let current=true
    setError('')
    loadClub().then(value=>{
      if(current) {setActive(value);setRange(value.club.settings.range)}
    }).catch(e=>{if(current)setError(e.message)})
    return ()=>{current=false}
  },[loadClub,authId])
  const club=active?.club??emptyClub
  useEffect(()=>{document.documentElement.dataset.theme=club.settings.theme},[club.settings.theme])
  const sessions=useMemo(()=>filterSessions(club.sessions,range),[club.sessions,range])
  const roster=useMemo(()=>club.players.map(p=>playerStats(p,sessions)),[club.players,sessions])
  async function save(next:Club) {
    if(active?.role!=='admin') throw Error('Administrator access is required.')
    if(saving.current) throw Error('A change is already being saved.')
    saving.current=true
    setBusy(true)
    try {
      const valid=readBackup(JSON.stringify(next))
      if(supabase) {
        const {data,error}=await supabase.rpc('write_club',{payload:valid,expected_revision:active.revision})
        if(error) throw Error(error.message)
        setActive({...active,club:valid,revision:data})
      } else {
        localStorage.setItem(localKey,JSON.stringify(valid))
        setActive({...active,club:valid})
      }
    } finally {saving.current=false;setBusy(false)}
  }
  if(supabase&&auth===null) return <Login/>
  if(error) return <div className="auth-screen"><main className="panel auth-panel"><h1>Club unavailable</h1><p role="alert">{error}</p><button className="button" onClick={()=>location.reload()}>Retry</button></main></div>
  if(!active) return <div className="auth-screen" role="status"><div className="panel auth-panel"><img src="/river.svg" alt="" width="48"/><p>Loading the club…</p><div className="skeleton"/><div className="skeleton"/></div></div>
  if(!active.role) return <div className="auth-screen"><main className="panel auth-panel"><h1>Membership required</h1><p>Your account needs an invitation from the club administrator.</p><button className="button" onClick={()=>supabase?.auth.signOut()}>Sign out</button></main></div>
  return <ClubContext.Provider value={{club,range,setRange,sessions,roster,canEdit:active.role==='admin',save,cloud:!!supabase,email:auth?.user.email,busy}}>{children}</ClubContext.Provider>
}

