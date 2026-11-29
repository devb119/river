import { useState, type CSSProperties, type ReactNode } from 'react'
import { CalendarDays, Download, Pencil, Spade } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { useClub } from '../data/club'
import { csv, download } from '../domain/files'
import { day, monthLabel, number, pct } from '../domain/format'
import { playerInsights } from '../domain/insights'
import { searchKey, type Player } from '../domain/model'
import { mean, type PlayerStats } from '../domain/stats'
import { CalendarHeat, Outcomes, RadarView, SeriesChart, Spark } from '../ui/charts'
import { Avatar, Button, Empty, FormDots, Help, Insights, Modal, Money, Notice, PageTitle, Panel, SearchBox } from '../ui/components'
import { observationFields, PlayerEditor } from './Settings'

const tabs=['Overview','Performance charts','Insights','Observations','Session history'] as const
const streak=(value:number)=>value>0?value+' wins':value<0?-value+' losses':'—'
const metric=(label:string,value:ReactNode,help?:string)=>({label,value,help})
export default function Profile() {
  const {playerId}=useParams()
  const {roster,canEdit}=useClub()
  const row=roster.find(s=>s.player.id===playerId)
  if(!row) return <><PageTitle title="Player unavailable"/><Empty title="Player not found" text="Open a profile from the club roster."/><Button asChild><Link to="/players">Players</Link></Button></>
  return <PlayerProfile key={playerId} row={row} cohort={roster} canEdit={canEdit}/>
}
function PlayerProfile({row,cohort,canEdit}:{row:PlayerStats;cohort:PlayerStats[];canEdit:boolean}) {
  const [tab,setTab]=useState<(typeof tabs)[number]>('Overview')
  const [editing,setEditing]=useState(false)
  const p=row.player
  const {club}=useClub()
  const dated=club.sessions.filter(s=>Object.hasOwn(s.results,p.id)).map(s=>s.date).sort()
  const resultSeries=[{key:'total',name:p.name,color:p.color}]
  return <>
    <Link className="breadcrumb" to="/players">Players <span>/</span> {p.name}</Link>
    <header className="profile-hero" style={{'--player':p.color} as CSSProperties}>
      <div className="profile-emblem" aria-hidden="true"><Spade/></div>
      <div className="profile-identity"><Avatar player={p} large/><div><p className="eyebrow">PLAYER PROFILE</p><h1>{p.name}</h1>{p.nickname&&<p className="nickname">{p.nickname}</p>}{dated.length>0&&<p className="profile-dates"><CalendarDays size={15}/>{day(dated[0])} – {day(dated.at(-1))}</p>}</div></div>
      {canEdit&&<Button className="profile-edit" onClick={()=>setEditing(true)}><Pencil size={16}/> Edit profile</Button>}
      <div className="profile-head-stats"><div><span>Net result</span><strong><Money value={row.n?row.total:null}/></strong></div><div><span>Win rate</span><strong>{pct(row.winRate)}</strong></div><div><span>Sessions played</span><strong>{row.n}</strong></div><div><span>Recent form</span><FormDots values={row.entries.slice(-5).map(e=>e.result)}/></div></div>
      <div className="profile-spark"><Spark values={row.entries.map(e=>e.total)} color={p.color} height={55}/></div>
    </header>
    <nav className="tabs" aria-label="Player profile views">{tabs.filter(t=>t!=='Observations'||canEdit).map(t=><button aria-pressed={tab===t} onClick={()=>setTab(t)} key={t}>{t}</button>)}</nav>
    {tab==='Overview'&&<div className="section-stack">
      <div className="split-grid profile-overview"><Panel title="Cumulative result" subtitle="Running balance over recorded appearances"><SeriesChart data={row.entries.map(e=>({date:e.date,total:e.total}))} series={resultSeries} kind="area"/></Panel>
      <Panel className="collectible" title="Player card" style={{'--player':p.color} as CSSProperties}><div className="collectible-id"><Avatar player={p} large/><div><h3>{p.name}</h3><span>{row.n} played · {pct(row.winRate)} wins</span></div><Money value={row.average}/></div><RadarView rows={[row]} cohort={cohort}/></Panel></div>
      <Panel title="Performance record" subtitle="Calculated from the selected dates"><Statistics row={row}/></Panel>
      <div className="equal-grid"><Panel title="Result distribution"><Outcomes wins={row.wins} losses={row.losses} evens={row.evens}/></Panel><Panel title="Latest appearances"><Recent row={row}/></Panel></div>
      {p.notes&&<Panel title="Profile notes"><p className="prewrap">{p.notes}</p></Panel>}
    </div>}
    {tab==='Performance charts'&&<Charts row={row}/>}
    {tab==='Insights'&&<Panel title="Player analysis" subtitle="Observations from the selected session results" className="editorial"><Insights items={playerInsights(row)}/></Panel>}
    {tab==='Observations'&&<Observations player={p}/>}
    {tab==='Session history'&&<History row={row}/>}
    {editing&&<PlayerEditor player={p} onClose={()=>setEditing(false)}/>}
  </>
}
function Statistics({row:s}:{row:PlayerStats}) {
  const metrics=[
    metric('Total result',<Money value={s.n?s.total:null}/>),metric('Win / loss / break-even',s.wins+' / '+s.losses+' / '+s.evens),metric('Participation',pct(s.participation),'Recorded appearances divided by club sessions.'),
    metric('Average result',<Money value={s.average}/>,'Includes break-even sessions.'),metric('Median result',<Money value={s.median}/>),
    metric('Average win',<Money value={s.avgWin}/>),metric('Average loss',<Money value={s.avgLoss}/>),metric('Largest win',s.biggestWin?<><Money value={s.biggestWin.result}/><small>{day(s.biggestWin.date)}</small></>:'—'),
    metric('Largest loss',s.biggestLoss?<><Money value={s.biggestLoss.result}/><small>{day(s.biggestLoss.date)}</small></>:'—'),metric('Profit factor',number(s.factor)+(s.factor!==null&&Number.isFinite(s.factor)?'×':''),'Positive results divided by absolute losses. A positive record with no losses displays infinity.'),
    metric('Volatility',<Money value={s.volatility} signed={false} color={false}/>,'Population standard deviation of recorded results.'),metric('Maximum drawdown',<Money value={s.n?s.drawdown:null} signed={false} color={false}/>,'Largest cumulative peak-to-trough drop, including a starting balance of zero.'),
    metric('Longest winning streak',s.longestWin,'Break-even resets streaks. Missing appearances are skipped.'),metric('Longest losing streak',s.longestLoss),metric('Current streak',streak(s.streak)),
    metric('Best month',s.bestMonth?<><Money value={s.bestMonth.total}/><small>{monthLabel(s.bestMonth.month)}</small></>:'—'),
    metric('Worst month',s.worstMonth?<><Money value={s.worstMonth.total}/><small>{monthLabel(s.worstMonth.month)}</small></>:'—'),
  ]
  return <div className="metric-grid">{metrics.map(m=><div key={m.label}><span>{m.label} {m.help&&<Help text={m.help}/>}</span><strong>{m.value}</strong></div>)}</div>
}
function Recent({row}:{row:PlayerStats}){return <div className="recent-stat-list">{row.recent.map(r=><div key={r.window}><span>Last {r.window} sessions <small>{r.count} recorded</small></span><Money value={r.count?r.total:null}/></div>)}</div>}
function Charts({row}:{row:PlayerStats}) {
  const [window,setWindow]=useState(5)
  const values=row.entries.map(e=>e.result)
  const series=(key:string,name:string,color=row.player.color)=>[{key,name,color}]
  const min=Math.min(...values,0), max=Math.max(...values,0), step=(max-min||1)/9
  const bins=Array.from({length:9},(_,i)=>({name:number(min+i*step)+' to '+number(min+(i+1)*step),count:values.filter(v=>Math.min(8,Math.floor((v-min)/step))===i).length}))
  const recent=row.recent[1]
  const historical=mean(values.slice(0,-recent.count))
  if(!row.n) return <Panel><Empty/></Panel>
  return <div className="section-stack">
    <Panel title="Session-by-session results"><SeriesChart data={row.entries.map(e=>({date:e.date,result:e.result}))} series={series('result','Result','var(--accent)')} kind="bar" signColors/></Panel>
    <div className="equal-grid"><Panel title="Rolling average" subtitle="Full windows of recorded appearances" action={<select aria-label="Rolling average window" value={window} onChange={e=>setWindow(Number(e.target.value))}>{[5,10,20].map(n=><option key={n} value={n}>{n} sessions</option>)}</select>}><SeriesChart data={row.entries.flatMap((e,i)=>i+1<window?[]:[{date:e.date,average:mean(values.slice(i+1-window,i+1))}])} series={series('average','Rolling average')}/></Panel><Panel title="Historical drawdown"><SeriesChart data={row.entries.map(e=>({date:e.date,drawdown:e.drawdown}))} series={series('drawdown','Drawdown','var(--red)')} kind="area"/></Panel></div>
    <div className="equal-grid"><Panel title="Monthly results"><SeriesChart data={row.months} series={series('total','Monthly result')} x="month" kind="bar" signColors/></Panel><Panel title="Monthly participation"><SeriesChart data={row.months} series={series('count','Appearances')} x="month" kind="bar"/></Panel></div>
    <Panel title="Calendar of results" subtitle="Daily combined net result for recorded appearances"><CalendarHeat stats={row}/></Panel>
    <div className="equal-grid"><Panel title="Session result histogram"><SeriesChart data={bins} series={series('count','Occurrences')} kind="bar" x="name"/></Panel><Panel title="Recent and preceding results" subtitle="Average result per appearance"><SeriesChart data={[{name:'Last '+recent.count,average:recent.average},{name:'Preceding '+(row.n-recent.count),average:historical}]} series={series('average','Average result')} kind="bar" x="name" signColors/></Panel></div>
  </div>
}
function Observations({player}:{player:Player}) {
  const {club,canEdit,save,busy}=useClub()
  const [editing,setEditing]=useState(false)
  const [notes,setNotes]=useState(player.observations)
  const [error,setError]=useState('')
  return <Panel title="Scouting report" subtitle="Subjective observations recorded by club administrators." action={canEdit&&<Button onClick={()=>{setNotes(player.observations);setError('');setEditing(true)}}><Pencil size={16}/> Edit observations</Button>}>
    <div className="observation-grid">{observationFields.map(field=><article key={field}><h3>{field}</h3><p className="muted prewrap">{player.observations[field]||'No observation recorded.'}</p></article>)}</div>
    <Modal title="Edit observations" description="Record subjective observations from play." open={editing} onOpenChange={setEditing}><form onSubmit={async e=>{
      e.preventDefault();try{await save({...club,players:club.players.map(p=>p.id===player.id?{...p,observations:notes}:p)});setEditing(false)}catch(e){setError((e as Error).message)}
    }}><div className="form-grid">{observationFields.map(f=><label key={f}>{f}<textarea rows={2} value={notes[f]??''} onChange={e=>setNotes({...notes,[f]:e.target.value})}/></label>)}</div><Notice error text={error}/><div className="modal-actions"><Button type="button" onClick={()=>setEditing(false)}>Cancel</Button><Button variant="primary" disabled={busy}>Save observations</Button></div></form></Modal>
  </Panel>
}
function History({row}:{row:PlayerStats}) {
  const [query,setQuery]=useState('')
  const [sort,setSort]=useState('newest')
  const [filter,setFilter]=useState('all')
  const filtered=row.entries.filter(e=>{
    const text=[e.date,day(e.date),e.session.notes,e.session.resultNotes?.[row.player.id]].filter(Boolean).join(' ')
    return searchKey(text).includes(searchKey(query))&&(filter==='all'||(filter==='wins'?e.result>0:filter==='losses'?e.result<0:e.result===0))
  }).sort((a,b)=>sort==='result'?b.result-a.result:sort==='oldest'?a.date.localeCompare(b.date)||a.session.order-b.session.order:b.date.localeCompare(a.date)||b.session.order-a.session.order)
  return <Panel title="Session history" subtitle={filtered.length+' recorded appearances'} action={<Button onClick={()=>download('river-player-'+row.player.id+'.csv','\uFEFF'+csv([['Date','Result','Cumulative result','Players','Session notes','Player notes'],
    ...filtered.map(e=>[e.date,e.result,e.total,Object.keys(e.session.results).length,e.session.notes,e.session.resultNotes?.[row.player.id]])]),'text/csv;charset=utf-8')} disabled={!filtered.length}><Download size={16}/> Export CSV</Button>}>
    <div className="toolbar history-toolbar"><SearchBox label="Search dates or notes" value={query} onChange={setQuery}/><select aria-label="Filter by result" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All results</option><option value="wins">Wins</option><option value="losses">Losses</option><option value="even">Break-even</option></select><select aria-label="Sort player sessions" value={sort} onChange={e=>setSort(e.target.value)}><option value="newest">Newest</option><option value="oldest">Oldest</option><option value="result">Highest result</option></select></div>
    {filtered.length?<div className="table-scroll"><table className="data-table"><thead><tr><th>Date</th><th>Result</th><th>Cumulative</th><th>Players</th><th>Notes</th></tr></thead><tbody>{filtered.map(e=><tr key={e.session.id}><th scope="row"><Link to={'/sessions/'+e.session.id}>{day(e.date)}</Link></th><td><Money value={e.result}/></td><td><Money value={e.total}/></td><td>{Object.keys(e.session.results).length}</td><td>{[e.session.notes,e.session.resultNotes?.[row.player.id]].filter(Boolean).join(' · ')||'—'}</td></tr>)}</tbody></table></div>:<Empty/>}
  </Panel>
}

