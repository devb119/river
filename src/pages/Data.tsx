import { useMemo, useRef, useState } from 'react'
import { DatabaseBackup, Download, FileSpreadsheet, UploadCloud } from 'lucide-react'
import { useClub } from '../data/club'
import { backup, csv, download, excel, guessMapping, mergeClub, parseTable, readBackup, readWorkbook, sessionRows, workbookInput, type Mapping } from '../domain/files'
import { day } from '../domain/format'
import { accounting, playerStats } from '../domain/stats'
import type { Club } from '../domain/model'
import { Button, Empty, Modal, Money, Notice, PageTitle, Panel } from '../ui/components'

type Upload={name:string; workbook:ReturnType<typeof readWorkbook>}|{name:string; backup:Club}
const mime='text/csv;charset=utf-8'
export default function Data() {
  const {club,canEdit,save,busy}=useClub()
  const [upload,setUpload]=useState<Upload|null>(null)
  const [sheet,setSheet]=useState('')
  const [mapping,setMapping]=useState<Mapping>({header:0,date:0,players:[]})
  const [mode,setMode]=useState<'merge'|'replace'>('merge')
  const [confirm,setConfirm]=useState(false)
  const [error,setError]=useState('')
  const [message,setMessage]=useState('')
  const [drag,setDrag]=useState(false)
  const [reading,setReading]=useState(false)
  const fileInput=useRef<HTMLInputElement>(null)
  const fileRead=useRef(0)
  const input=useMemo(()=>upload&&'workbook' in upload?workbookInput(upload.workbook,sheet):null,[upload,sheet])
  const preview=useMemo(()=>upload&&!input&&'backup' in upload?{club:upload.backup,errors:[],warnings:[]}:
    input?parseTable(input,mapping,mode==='replace'?{...club,players:[],sessions:[]}:club):null,[input,upload,mapping,club,mode])
  const merge=useMemo(()=>preview&&!preview.errors.length?mergeClub(club,preview.club):null,[club,preview])
  async function accept(file:File|undefined) {
    if(!file||!canEdit) return
    const attempt=++fileRead.current
    setError('');setMessage('');setUpload(null);setConfirm(false);setReading(true)
    try {
      if(file.size>20*1024*1024) throw Error('Choose a file smaller than 20 MB.')
      if(/\.json$/i.test(file.name)) {
        const restored=readBackup(await file.text())
        if(attempt!==fileRead.current)return
        setUpload({name:file.name,backup:restored});setMode('replace')
      } else if(/\.(xlsx|xls|csv)$/i.test(file.name)) {
        const workbook=readWorkbook(await file.arrayBuffer())
        const initial=workbookInput(workbook)
        if(attempt!==fileRead.current)return
        setSheet(initial.title);setMapping(guessMapping(initial));setUpload({name:file.name,workbook});setMode('merge')
      } else throw Error('Choose an Excel workbook, CSV file or JSON backup.')
    } catch(e) {if(attempt===fileRead.current)setError((e as Error).message)} finally {if(attempt===fileRead.current){setReading(false);if(fileInput.current)fileInput.current.value=''}}
  }
  async function apply() {
    if(!preview||preview.errors.length||!merge||mode==='merge'&&merge.conflicts.length) return
    try {
      const next=mode==='replace'?preview.club:merge.club
      await save(next)
      setMessage(mode==='replace'?'Restored '+next.sessions.length+' sessions and '+next.players.length+' players.':'Imported '+(next.sessions.length-club.sessions.length)+' sessions. '+merge.duplicates+' existing sessions skipped.')
      setUpload(null);setConfirm(false);setError('')
    } catch(e) {setConfirm(false);setError((e as Error).message)}
  }
  const valid=!!preview&&!preview.errors.length&&!!merge&&(mode==='replace'||!merge.conflicts.length)
  const columns=input?.rows[mapping.header]??[]
  const selectSheet=(title:string)=>{
    if(!upload||!('workbook' in upload))return
    try {const next=workbookInput(upload.workbook,title);setSheet(title);setMapping(guessMapping(next));setError('')}catch(e){setError((e as Error).message)}
  }
  return <><PageTitle tag="CLUB OPERATIONS" title="Data management" description="Preview imports, export records and back up your club."/>
    <div className="split-grid">
      <Panel title="Import club data" subtitle="Original Excel workbooks, CSV records and River JSON backups.">
        {canEdit?<div className={'dropzone '+(drag?'dragging':'')} onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)} onDrop={e=>{e.preventDefault();setDrag(false);void accept(e.dataTransfer.files[0])}}>
          <span className="icon-tile"><UploadCloud size={23}/></span><strong>{reading?'Reading and validating…':'Drop a file here'}</strong><span className="muted">.xlsx, .xls, .csv or .json</span>
          <Button variant="primary" onClick={()=>fileInput.current?.click()} disabled={reading}>Browse files</Button>
          <input ref={fileInput} className="sr-only" aria-label="Import file" type="file" tabIndex={-1} accept=".xlsx,.xls,.csv,.json" onChange={e=>void accept(e.target.files?.[0])}/>
        </div>:<Empty title="Administrator access required" text="Club administrators can import or replace official records."/>}
        <Notice text={error} error/><Notice text={message}/>
      </Panel>
      <Panel title={canEdit?'Export and back up':'Public exports'} subtitle={club.sessions.length+' sessions · '+club.players.length+' players'} className="export-panel">
        {canEdit&&<Export icon={<DatabaseBackup size={19}/>} title="Complete JSON backup" detail="Sessions, player profiles, observations and settings" onClick={()=>download('river-club-backup.json',backup(club),'application/json')}/>}
        <Export icon={<FileSpreadsheet size={19}/>} title="Excel workbook" detail={canEdit?'Raw results and source accounting fields':'Public session results'} onClick={()=>download('river-sessions.xlsx',excel(club),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')}/>
        <Export icon={<Download size={19}/>} title="Session CSV" detail={canEdit?'Raw results, dates, order and session notes':'Public results, dates and order'} onClick={()=>download('river-sessions.csv','\uFEFF'+csv(sessionRows(club)),mime)}/>
        <Export icon={<Download size={19}/>} title="Player statistics CSV" detail="Calculated all-time player statistics" onClick={()=>download('river-player-statistics.csv','\uFEFF'+csv([['Player','Net result','Played','Wins','Losses','Break-even','Win rate','Participation rate','Average','Median','Average win','Average loss','Profit factor','Drawdown','Volatility','Largest win','Largest win date','Largest loss','Largest loss date','Longest win streak','Longest loss streak','Current signed streak','Last 5','Last 10','Last 20','Best month','Best month result','Worst month','Worst month result'],
          ...club.players.map(p=>{const s=playerStats(p,club.sessions);return [p.name,s.total,s.n,s.wins,s.losses,s.evens,s.winRate,s.participation,s.average,s.median,s.avgWin,s.avgLoss,s.factor===Infinity?'Infinity':s.factor,s.drawdown,s.volatility,s.biggestWin?.result,s.biggestWin?.date,s.biggestLoss?.result,s.biggestLoss?.date,s.longestWin,s.longestLoss,s.streak,...s.recent.map(r=>r.count?r.total:null),s.bestMonth?.month,s.bestMonth?.total,s.worstMonth?.month,s.worstMonth?.total]})]),mime)}/>
      </Panel>
    </div>
    {upload&&preview&&<Panel title="Import preview" subtitle={upload.name} action={<Button onClick={()=>{setUpload(null);setError('')}}>Discard preview</Button>}>
      {input&&'workbook' in upload&&<fieldset className="mapping-controls">
        <div className="form-grid"><label>Worksheet<select value={sheet} onChange={e=>selectSheet(e.target.value)}>{upload.workbook.SheetNames.map(s=><option key={s}>{s}</option>)}</select></label>
        <label>Header row<input type="number" min="1" max={input.rows.length} value={mapping.header+1} onChange={e=>{const index=e.target.valueAsNumber-1;if(Number.isInteger(index)&&index>=0&&index<input.rows.length)setMapping(guessMapping(input,index))}}/></label>
        <label>Date column<select value={mapping.date} onChange={e=>{const date=Number(e.target.value);setMapping({...mapping,date,players:mapping.players.filter(i=>i!==date)})}}>{columns.map((h,i)=><option key={i} value={i}>{String(h??'Column '+(i+1))}</option>)}</select></label></div>
        <details className="metric-explainer"><summary>Map player columns</summary><div className="mapping-columns">{columns.map((h,i)=>h!==null&&i!==mapping.date?<label key={i} className="check-label"><input type="checkbox" checked={mapping.players.includes(i)} onChange={e=>setMapping({...mapping,players:e.target.checked?[...mapping.players,i].sort((a,b)=>a-b):mapping.players.filter(v=>v!==i)})}/>{String(h)}</label>:null)}</div></details>
      </fieldset>}
      {preview.errors.length>0&&<div className="notice notice-error" role="alert"><strong>{preview.errors.length} validation issues</strong><ul>{preview.errors.slice(0,12).map((e,i)=><li key={i}>{e}</li>)}</ul></div>}
      {preview.warnings.map(w=><Notice key={w} text={w}/>)}
      {mode==='merge'&&!!merge?.duplicates&&<Notice text={merge.duplicates+' matching sessions already exist and will be skipped.'}/>}
      {mode==='merge'&&!!merge?.conflicts.length&&<Notice error text={merge.conflicts.length+' existing session IDs have different financial results. Resolve the source conflicts or explicitly choose Replace. '+merge.conflicts.slice(0,4).join(', ')}/>}
      <div className="import-summary"><strong>{preview.club.sessions.length} sessions · {preview.club.players.length} players</strong>
        <label>Import mode<select value={mode} onChange={e=>setMode(e.target.value as typeof mode)}><option value="merge">Merge new sessions</option><option value="replace">Replace club data</option></select></label></div>
      {!!preview.club.sessions.length&&<div className="table-scroll import-table"><table className="data-table"><thead><tr><th>Date</th><th>Players</th><th>Movement</th><th>Difference</th></tr></thead><tbody>{preview.club.sessions.slice(0,8).map(s=>{
        const a=accounting(s.results,preview.club.settings.tolerance)
        return <tr key={s.id}><th scope="row">{day(s.date)}</th><td>{a.count}</td><td><Money value={a.movement} signed={false} color={false}/></td><td><Money value={a.net} color={!a.balanced}/></td></tr>
      })}</tbody></table></div>}
      <div className="modal-actions"><Button variant="primary" disabled={!valid||busy} onClick={()=>mode==='replace'?setConfirm(true):void apply()}>{busy?'Importing…':mode==='replace'?'Review replacement':'Merge records'}</Button></div>
    </Panel>}
    <Modal title="Replace club data" description={'Replace '+club.sessions.length+' sessions and '+club.players.length+' player records with the previewed file. This also replaces profile information and observations.'} open={confirm} onOpenChange={setConfirm}><div className="modal-actions"><Button onClick={()=>setConfirm(false)}>Cancel</Button><Button variant="danger" onClick={apply} disabled={busy}>Replace data</Button></div></Modal>
  </>
}
function Export({icon,title,detail,onClick}:{icon:React.ReactNode;title:string;detail:string;onClick:()=>void}) {
  return <button className="export-item" onClick={onClick}><span className="icon-tile">{icon}</span><span><strong>{title}</strong><small>{detail}</small></span><Download size={16}/></button>
}

