import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, Check, ChevronDown, CircleAlert, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { useClub } from '../data/club'
import { day } from '../domain/format'
import { isISO, orderSessions, searchKey, type Session } from '../domain/model'
import { accounting, localDate } from '../domain/stats'
import { Avatar, Button, Empty, Help, Modal, Money, Notice, PageTitle, Panel, SearchBox } from '../ui/components'
import { PlayerEditor } from './Settings'

function Status({balanced}:{balanced:boolean}) {return <span className={'status-pill '+(balanced?'balanced':'flagged')}>{balanced?<Check size={14}/>:<CircleAlert size={14}/>} {balanced?'Balanced':'Unbalanced'}</span>}
export function SessionList({sessions}:{sessions:Session[]}) {
  const {club}=useClub()
  if(!sessions.length) return <Empty title="No sessions found"/>
  return <div className="session-list">{sessions.map(s=>{
    const a=accounting(s.results,club.settings.tolerance)
    const players=club.players.filter(p=>Object.hasOwn(s.results,p.id))
    return <details key={s.id} className="session-row"><summary><div className="session-date"><span className="icon-tile"><CalendarDays size={17}/></span><span><strong>{day(s.date)}</strong><small>{players.length} at the table</small></span></div>
      <div className="avatar-stack">{players.slice(0,6).map(p=><Avatar key={p.id} player={p}/>)}{players.length>6&&<span className="stack-more">+{players.length-6}</span>}</div>
      <div className="session-movement"><Money value={a.movement} color={false} signed={false}/><small>Movement</small></div><Status balanced={a.balanced}/><ChevronDown size={17} className="session-chevron"/>
    </summary><div className="session-expanded"><div className="result-grid">{players.map(p=><Link key={p.id} to={'/players/'+p.id} className="result-item"><Avatar player={p}/><span>{p.name}</span><Money value={s.results[p.id]}/></Link>)}</div>{s.notes&&<p className="muted prewrap">{s.notes}</p>}<Button asChild><Link to={'/sessions/'+s.id}>Session details</Link></Button></div></details>
  })}</div>
}
export default function Sessions() {
  const {club,sessions,canEdit}=useClub()
  const [query,setQuery]=useState('')
  const [only,setOnly]=useState(false)
  const [reverse,setReverse]=useState(true)
  const location=useLocation()
  const navigate=useNavigate()
  const [creating,setCreating]=useState(canEdit&&!!location.state?.create)
  useEffect(()=>{
    if(location.state?.create) navigate(location.pathname+location.search+location.hash,{replace:true,state:null})
  },[location,navigate])
  const filtered=sessions.filter(s=>{
    const names=club.players.filter(p=>Object.hasOwn(s.results,p.id)).map(p=>p.name).join(' ')
    return searchKey(s.date+' '+day(s.date)+' '+s.notes+' '+names).includes(searchKey(query))&&(!only||!accounting(s.results,club.settings.tolerance).balanced)
  })
  return <><PageTitle tag="THE LEDGER" title="Session history" description="Browse the results and accounting status of each recorded session." actions={canEdit&&<Button variant="primary" onClick={()=>setCreating(true)}><Plus size={18}/> New session</Button>}/>
    <Panel title="Recorded sessions" subtitle={filtered.length+' matching sessions'} action={<div className="toolbar table-controls"><SearchBox label="Search sessions" value={query} onChange={setQuery}/><select aria-label="Session order" value={reverse?'latest':'oldest'} onChange={e=>setReverse(e.target.value==='latest')}><option value="latest">Newest first</option><option value="oldest">Oldest first</option></select><label className="check-label"><input type="checkbox" checked={only} onChange={e=>setOnly(e.target.checked)}/> Unbalanced only</label></div>}>
      <SessionList sessions={reverse?[...filtered].reverse():filtered}/>
    </Panel>{creating&&<SessionEditor onClose={()=>setCreating(false)}/>}</>
}
export function SessionDetail() {
  const {sessionId}=useParams()
  const {club,canEdit,save,busy}=useClub()
  const navigate=useNavigate()
  const [editing,setEditing]=useState(false)
  const [deleting,setDeleting]=useState(false)
  const [error,setError]=useState('')
  const session=club.sessions.find(s=>s.id===sessionId)
  if(!session) return <><PageTitle title="Session unavailable"/><Empty title="Session not found" text="The session may have been removed."/><Button asChild><Link to="/sessions">Session history</Link></Button></>
  const a=accounting(session.results,club.settings.tolerance)
  const participants=club.players.filter(p=>Object.hasOwn(session.results,p.id))
  return <>
    <Link className="breadcrumb" to="/sessions">Session history</Link>
    <PageTitle tag="SESSION RECORD" title={day(session.date)} description={participants.length+' recorded participations'} actions={canEdit&&<div className="toolbar"><Button onClick={()=>setEditing(true)}><Pencil size={16}/> Edit session</Button><Button variant="danger" onClick={()=>setDeleting(true)}><Trash2 size={16}/> Delete</Button></div>}/>
    <div className="split-grid"><Panel title="Player results"><div className="table-scroll"><table className="data-table"><thead><tr><th>Player</th><th>Result</th><th>Notes</th></tr></thead><tbody>{participants.map(p=><tr key={p.id}><th scope="row"><Link to={'/players/'+p.id} className="player-link"><Avatar player={p}/>{p.name}</Link></th><td><Money value={session.results[p.id]}/></td><td>{session.resultNotes?.[p.id]||'—'}</td></tr>)}</tbody></table></div>{!participants.length&&<Empty title="No recorded results"/>}</Panel>
    <Panel title="Accounting" action={<Status balanced={a.balanced}/>}><AccountingValues results={session.results}/>
      {session.source&&<details className="metric-explainer"><summary>Original worksheet values</summary><dl className="readout"><dt>Source row</dt><dd>{session.source.row??'—'}</dd><dt>Double check</dt><dd>{session.source.check??'—'}</dd><dt>Cached net</dt><dd><Money value={session.source.net}/></dd><dt>Cached Pot <Help text="The worksheet formula doubles the sum of positive player results. It differs from absolute movement in unbalanced sessions."/></dt><dd><Money value={session.source.pot} color={false} signed={false}/></dd></dl></details>}
      <h3>Session notes</h3><p className="muted prewrap">{session.notes||'No notes recorded.'}</p>
    </Panel></div>
    {editing&&<SessionEditor session={session} onClose={()=>setEditing(false)}/>}
    <Modal title="Delete session" description={'Permanently remove the '+day(session.date)+' session and its results.'} open={deleting} onOpenChange={setDeleting}><Notice text={error} error/><div className="modal-actions"><Button onClick={()=>setDeleting(false)}>Cancel</Button><Button variant="danger" disabled={busy} onClick={async()=>{try {await save({...club,sessions:club.sessions.filter(s=>s.id!==session.id)});navigate('/sessions')} catch(e){setError((e as Error).message)}}}>Delete session</Button></div></Modal>
  </>
}
function AccountingValues({results}:{results:Record<string,number>}) {
  const {club}=useClub()
  const a=accounting(results,club.settings.tolerance)
  return <dl className="readout"><dt>Positive results</dt><dd><Money value={a.positive}/></dd><dt>Negative results</dt><dd><Money value={a.negative}/></dd><dt>Accounting difference</dt><dd><Money value={a.net} color={!a.balanced}/></dd><dt>Financial movement <Help text="Sum of absolute player results."/></dt><dd><Money value={a.movement} signed={false} color={false}/></dd></dl>
}
function parseSessionResult(raw:string) {
  const value=raw.trim().replace(/^−/,'-').replace(',','.')
  if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value)) return null
  const amount=Number(value)
  return Number.isFinite(amount)?amount:null
}
function SessionEditor({session,onClose}:{session?:Session;onClose:()=>void}) {
  const {club,busy,save}=useClub()
  const navigate=useNavigate()
  const [date,setDate]=useState(session?.date??localDate())
  const [notes,setNotes]=useState(session?.notes??'')
  const [values,setValues]=useState<Record<string,string>>(()=>Object.fromEntries(Object.entries(session?.results??{}).map(([id,n])=>[id,String(n)])))
  const [resultNotes,setResultNotes]=useState<Record<string,string>>(session?.resultNotes??{})
  const [adding,setAdding]=useState(false)
  const [error,setError]=useState('')
  const [confirmed,setConfirmed]=useState(false)
  const results=useMemo(()=>Object.fromEntries(Object.entries(values).flatMap(([id,value])=>{
    const amount=parseSessionResult(value)
    return amount===null?[]:[[id,amount] as const]
  })),[values])
  const status=accounting(results,club.settings.tolerance)
  function updateResult(id:string,value:string) {
    setValues(previous=>({...previous,[id]:value}))
    setConfirmed(false)
  }
  async function submit() {
    setError('')
    if(!isISO(date)) {setError('Enter a valid session date.');return}
    if(!Object.keys(results).length || Object.keys(results).length!==Object.keys(values).length) {setError('Enter a numeric result for each selected participant. Use 0 for break-even.');return}
    if(!status.balanced&&!confirmed) {setConfirmed(true);return}
    const id=session?.id??crypto.randomUUID()
    const order=session&&date===session.date?session.order:Math.max(0,...club.sessions.map(s=>s.order))+1
    const entry:Session={...session,id,date,order,notes,results,resultNotes:Object.fromEntries(Object.entries(resultNotes).filter(([p,note])=>Object.hasOwn(results,p)&&note.trim()))}
    try {await save({...club,sessions:orderSessions([...club.sessions.filter(s=>s.id!==id),entry])});onClose();navigate('/sessions/'+id)} catch(e) {setError((e as Error).message)}
  }
  return <>
    <Modal title={session?'Edit session':'New session'} description="Select the players who took part. Type a minus sign for losses and use 0 for break-even." open={!adding} onOpenChange={o=>{if(!o)onClose()}}>
      <form onSubmit={e=>{e.preventDefault();void submit()}}>
        <div className="toolbar form-top"><label>Session date<input type="date" required value={date} onChange={e=>{setDate(e.target.value);setConfirmed(false)}}/></label><Button type="button" onClick={()=>setAdding(true)}><Plus size={16}/> Add player</Button></div>
        <div className="session-editor-players">{club.players.map(p=>{
          const selected=Object.hasOwn(values,p.id)
          const value=values[p.id]??''
          return <div key={p.id} className="session-editor-row"><label className="check-label"><input type="checkbox" checked={selected} onChange={e=>{const next={...values};if(e.target.checked)next[p.id]='';else delete next[p.id];setValues(next);setConfirmed(false)}}/><Avatar player={p}/>{p.name}</label><input aria-label={p.name+' result'} type="text" inputMode="text" autoComplete="off" autoCapitalize="none" spellCheck={false} placeholder="Result" disabled={!selected} value={value} onChange={e=>updateResult(p.id,e.target.value)}/>
          {selected&&<input aria-label={p.name+' result notes'} className="result-note-input" placeholder="Player result notes (optional)" value={resultNotes[p.id]??''} onChange={e=>setResultNotes({...resultNotes,[p.id]:e.target.value})}/>}</div>
        })}</div>
        <div className="accounting-box"><Status balanced={status.balanced}/><AccountingValues results={results}/></div>
        <label>Session notes or discrepancy explanation<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2}/></label>
        {confirmed&&!status.balanced&&<Notice text="This session is unbalanced. Confirm to preserve the entered amounts and accounting flag."/>}
        <Notice text={error} error/><div className="modal-actions"><Button type="button" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy}>{busy?'Saving…':confirmed&&!status.balanced?'Save unbalanced session':'Save session'}</Button></div>
      </form>
    </Modal>{adding&&<PlayerEditor onClose={()=>setAdding(false)} onSaved={id=>{setValues(v=>({...v,[id]:''}));setAdding(false)}}/>}
  </>
}

