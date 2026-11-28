import { useState } from 'react'
import { Eye, EyeOff, LockKeyhole, LogOut } from 'lucide-react'
import { useClub } from '../data/club'
import { Button, Modal, Notice } from './components'

export default function AdminAccess() {
  const {cloud,canEdit,canSignIn,signIn,signOut}=useClub()
  const [open,setOpen]=useState(false)
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  if(!cloud) return null
  return <>
    {canEdit?<button className="side-toggle admin-action" type="button" title="Log out" aria-label="Log out" disabled={pending} onClick={async()=>{
      setError('');setPending(true)
      try {await signOut()} catch(e) {setError((e as Error).message)} finally {setPending(false)}
    }}><LogOut size={17}/><span>Log out</span></button>:
    canSignIn&&<button className="side-toggle admin-action" type="button" title="Admin Login" aria-label="Admin Login" disabled={pending} onClick={()=>{setError('');setOpen(true)}}><LockKeyhole size={16}/><span>Admin Login</span></button>}
    {!open&&<Notice text={error} error/>}
    {open&&!canEdit&&<AdminLogin signIn={signIn} onClose={()=>setOpen(false)}/>}
  </>
}

function AdminLogin({signIn,onClose}:{signIn:(password:string)=>Promise<void>;onClose:()=>void}) {
  const [password,setPassword]=useState('')
  const [show,setShow]=useState(false)
  const [pending,setPending]=useState(false)
  const [error,setError]=useState('')
  return <Modal title="Admin Login" description="Enter the administrator password to edit the club ledger." open onOpenChange={next=>{if(!next&&!pending) onClose()}}>
    <form onSubmit={async event=>{
      event.preventDefault()
      if(pending) return
      setPending(true);setError('')
      try {await signIn(password);onClose()}
      catch(e) {setError((e as Error).message)}
      finally {setPending(false)}
    }}>
      <label htmlFor="admin-password">Password</label>
      <div className="password-input">
        <input id="admin-password" type={show?'text':'password'} autoComplete="current-password" required value={password} onChange={event=>setPassword(event.target.value)}/>
        <button type="button" className="icon-button" aria-label={show?'Hide password':'Show password'} onClick={()=>setShow(!show)}>{show?<EyeOff size={17}/>:<Eye size={17}/>}</button>
      </div>
      <Notice text={error} error/>
      <div className="modal-actions"><Button type="submit" variant="primary" disabled={pending}>{pending?'Signing in…':'Log in'}</Button></div>
    </form>
  </Modal>
}
