import { useMemo, useState } from 'react'
import { Activity as ActivityIcon, CalendarDays, ChartNoAxesCombined, CircleAlert, Layers3, SlidersHorizontal, Trophy, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { useClub } from '../data/club'
import { day, integer, number, pct } from '../domain/format'
import { clubInsights } from '../domain/insights'
import { imageSource, searchKey } from '../domain/model'
import { accounting, mean, sum, type PlayerStats } from '../domain/stats'
import { Activity, CumulativeChart, Diverging, MonthlyHeat, Outcomes, PerformanceScatter, SeriesChart, Spark } from '../ui/charts'
import { Avatar, Button, Counter, Empty, FormDots, Help, Insights, Money, Panel, SearchBox } from '../ui/components'
import { SessionList } from './Sessions'
import SeatRandomizer from '../ui/SeatRandomizer'
import RecentSessionsTable from '../ui/RecentSessionsTable'

const columns = [
  {key:'total',label:'Net result',default:true},{key:'n',label:'Played',default:true},{key:'wins',label:'Wins',default:false},
  {key:'losses',label:'Losses',default:false},{key:'evens',label:'Break-even',default:false},{key:'winRate',label:'Win rate',default:true},
  {key:'average',label:'Avg / session',default:false},{key:'avgWin',label:'Avg win',default:false},{key:'avgLoss',label:'Avg loss',default:false},
  {key:'factor',label:'Profit factor',default:false},{key:'drawdown',label:'Max drawdown',default:false},{key:'form',label:'Recent form',default:true},
  {key:'trend',label:'Trend',default:true},
] as const
type Column=typeof columns[number]['key']
type Sort=Exclude<Column,'form'|'trend'>|'name'
const ratio=(key:Column)=>key==='winRate'
function StatCell({row,column}:{row:PlayerStats;column:Column}) {
  if(column==='form') return <FormDots values={row.entries.slice(-5).map(e=>e.result)}/>
  if(column==='trend') return <div className="table-spark"><Spark height={27} values={row.entries.map(e=>e.total)} color={row.player.color}/></div>
  if(ratio(column)) return <span className="numeric">{pct(row.winRate)}</span>
  if(['n','wins','losses','evens'].includes(column)) return <span className="numeric">{row[column as 'n']}</span>
  if(column==='factor') return <span className="numeric">{number(row.factor)}{row.factor!==null&&Number.isFinite(row.factor)?'×':''}</span>
  return <Money value={row.n?row[column]:null} signed={column!=='drawdown'} color={column!=='drawdown'}/>
}
export function Leaderboard({rows,compact=false}:{rows:PlayerStats[];compact?:boolean}) {
  const [query,setQuery]=useState('')
  const [expanded,setExpanded]=useState(false)
  const [sort,setSort]=useState<{key:Sort;asc:boolean}>({key:'total',asc:false})
  const [visible,setVisible]=useState<Column[]>(columns.filter(c=>c.default).map(c=>c.key))
  const ranked=[...rows].sort((a,b)=>Number(b.n>0)-Number(a.n>0) || b.total-a.total || a.player.name.localeCompare(b.player.name,'vi'))
  const current=ranked.filter(r=>searchKey(r.player.name+' '+r.player.nickname).includes(searchKey(query))).sort((a,b)=>{
    if(sort.key==='name') return a.player.name.localeCompare(b.player.name,'vi')*(sort.asc?1:-1)
    const x=a[sort.key],y=b[sort.key]
    if(x===y) return 0
    if(x===null) return 1
    if(y===null) return -1
    return (x<y?-1:1)*(sort.asc?1:-1)
  })
  const sortBy=(key:Sort)=>setSort({key,asc:sort.key===key?!sort.asc:key==='name'})
  const ariaSort=(key:Sort)=>sort.key===key?(sort.asc?'ascending':'descending'):undefined
  return <Panel title="Leaderboard" subtitle="Net results and recent form" className="leaderboard" action={<div className="toolbar table-controls"><SearchBox label="Find a player" value={query} onChange={setQuery}/><details className="columns-menu"><summary className="button"><SlidersHorizontal size={16}/> Columns</summary><div>{columns.map(c=><label key={c.key}><input type="checkbox" checked={visible.includes(c.key)} onChange={()=>setVisible(visible.includes(c.key)?visible.filter(k=>k!==c.key):[...visible,c.key])}/>{c.label}</label>)}</div></details></div>}>
    {!current.length?<Empty title={query?'No matching players':'No players yet'} text={query?'Try a different name.':'Players appear when you import data or add a player.'}/>:<div className="table-scroll"><table className="data-table"><thead><tr><th scope="col">Rank</th><th scope="col" aria-sort={ariaSort('name')}><button onClick={()=>sortBy('name')}>Player</button></th>{columns.filter(c=>visible.includes(c.key)).map(c=><th scope="col" key={c.key} aria-sort={c.key==='form'||c.key==='trend'?undefined:ariaSort(c.key)}>{c.key==='form'||c.key==='trend'?c.label:<button onClick={()=>sortBy(c.key as Sort)}>{c.label}{sort.key===c.key?<span className="sort-indicator">{sort.asc?' ↑':' ↓'}</span>:null}</button>}</th>)}</tr></thead><tbody>
      {(compact&&!expanded&&!query?current.slice(0,5):current).map(row=>{const rank=ranked.indexOf(row)+1;return <tr key={row.player.id}><td><span className={'rank '+(rank===1&&row.n?'rank-first':'')}>{row.n?String(rank).padStart(2,'0'):'—'}</span></td><th scope="row"><Link className="player-link" to={'/players/'+row.player.id}><Avatar player={row.player}/><span>{row.player.name}{row.player.nickname&&<small>{row.player.nickname}</small>}</span></Link></th>{columns.filter(c=>visible.includes(c.key)).map(c=><td key={c.key}><StatCell row={row} column={c.key}/></td>)}</tr>})}
    </tbody></table></div>}
    {compact&&!query&&current.length>5&&<button className="text-button leaderboard-more" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show top five':'Show all '+current.length+' players'}</button>}
  </Panel>
}
export function ClubArtwork() {
  return <div className="club-art" aria-hidden="true"><div className="art-ring art-ring-outer"/><div className="art-ring art-ring-inner"/><div className="art-card art-card-back"><span>K<br/>♣</span><b>♣</b></div><div className="art-card art-card-front"><span>A<br/>♠</span><b>♠</b><span>A<br/>♠</span></div><div className="art-chip"><i>♠</i></div></div>
}
const views=['Standings','Club charts','Insights','Recent sessions'] as const
export default function Summary() {
  const {club,sessions,roster,canEdit}=useClub()
  const [view,setView]=useState<(typeof views)[number]>('Standings')
  const sorted=useMemo(()=>[...roster].sort((a,b)=>b.total-a.total),[roster])
  const validation=sessions.map(s=>accounting(s.results,club.settings.tolerance))
  const dates=club.sessions.map(s=>s.date).sort()
  const first=dates[0], latest=dates.at(-1)
  const discrepancies=validation.filter(s=>!s.balanced).length
  const movement=mean(validation.map(r=>r.movement))
  const totalPlay=sum(validation.map(r=>r.count))
  const leading=sorted.find(row=>row.n)
  return <>
    <motion.section className="club-hero" initial={{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:.28}}>
      <ClubArtwork/>
      <div className="hero-content"><div className="hero-tag"><span className="brand-mark"><img src={imageSource(club.settings.logo)??'/river.svg'} alt="" onError={e=>{if(!e.currentTarget.src.endsWith('/river.svg'))e.currentTarget.src='/river.svg'}}/></span> THE CLUB LEDGER</div><h1>{club.settings.name}</h1><p>Poker club results and analytics.</p>
        {first&&<div className="hero-date"><CalendarDays size={16}/>{day(first)} <span>—</span> {day(latest)}</div>}
      </div>
      <div className="hero-activity"><div><span>CLUB ACTIVITY</span><strong>{club.sessions.length} <small>sessions</small></strong><span>{club.players.length} CLUB PLAYERS</span></div><Activity sessions={[...club.sessions].sort((a,b)=>a.date.localeCompare(b.date))}/></div>
    </motion.section>
    {!club.sessions.length&&<Panel><Empty title={canEdit?'Bring your club history to the table':'No sessions recorded yet'} text={canEdit?'Import the original Excel workbook, a CSV, or a River backup to unlock the analytics.':'Recorded results will appear here when available.'} importLink={canEdit}/></Panel>}
    <div className="kpi-grid">
      <Kpi icon={<Layers3 size={17}/>} label="Recorded sessions" value={sessions.length} detail={sessions.length?day(sessions.at(-1)?.date)+' latest':'No sessions in range'}/>
      <Kpi icon={<Users size={17}/>} label="Club players" value={club.players.length} detail={totalPlay+' recorded appearances'}/>
      <Kpi icon={<ActivityIcon size={17}/>} label="Avg. table movement" value={movement} financial detail={sessions.length?'Largest '+number(Math.max(...validation.map(s=>s.movement))):''}/>
      <Kpi icon={<CircleAlert size={17}/>} label="Accounting flags" value={discrepancies} detail={discrepancies?'Review in session history':'Within tolerance'} warning={!!discrepancies}/>
    </div>
    <SeatRandomizer players={club.players} name={club.settings.name} logo={club.settings.logo}/>
    <nav className="tabs" aria-label="Club summary views">{views.map(v=><button key={v} aria-pressed={v===view} onClick={()=>setView(v)}>{v}</button>)}</nav>
    {view==='Standings'&&<div className="section-stack">
      <Leaderboard rows={roster} compact/>
      <div className="split-grid"><Panel title="Cumulative performance" subtitle="Running result by recorded session"><CumulativeChart sessions={sessions} players={club.players}/></Panel>
        <Panel title="From the ledger" subtitle="Observations from recorded results" className="editorial">
          {leading&&<Link to={'/players/'+leading.player.id} className="leader-callout"><Trophy size={19}/><Avatar player={leading.player}/><span><strong>{leading.player.name}</strong><small>Current table leader</small></span><Money value={leading.total}/></Link>}
          <Insights items={clubInsights(roster,sessions,club.settings.tolerance).slice(1)}/>
        </Panel></div>
    </div>}
    {view==='Club charts'&&<div className="section-stack">
      <Panel title="Cumulative performance"><CumulativeChart sessions={sessions} players={club.players}/></Panel>
      <Panel title="Net result by player"><Diverging rows={sorted}/></Panel>
      <Panel title="Monthly results" subtitle="Net result by player and month"><MonthlyHeat rows={sorted}/></Panel>
      <div className="equal-grid"><Panel title="Result distribution"><Outcomes wins={sum(roster.map(r=>r.wins))} losses={sum(roster.map(r=>r.losses))} evens={sum(roster.map(r=>r.evens))}/></Panel><Panel title="Participation frequency"><SeriesChart data={sorted.map(s=>({name:s.player.name,count:s.n}))} series={[{key:'count',name:'Sessions',color:'var(--accent)'}]} kind="bar" x="name"/></Panel></div>
      <div className="equal-grid"><Panel title="Financial movement" action={<Help text="Sum of absolute results for each session. This measure represents recorded result movement."/>}><SeriesChart data={sessions.map((s,i)=>({date:s.date,movement:validation[i].movement}))} series={[{key:'movement',name:'Financial movement',color:'var(--gold)'}]} kind="area"/></Panel><Panel title="Win rate and average result"><PerformanceScatter rows={roster}/></Panel></div>
      <Panel title="Average win and loss"><SeriesChart data={sorted.map(s=>({name:s.player.name,win:s.avgWin,loss:s.avgLoss}))} series={[{key:'win',name:'Average win',color:'var(--accent)'},{key:'loss',name:'Average loss',color:'var(--red)'}]} x="name" kind="bar"/></Panel>
    </div>}
    {view==='Insights'&&<Panel title="From the ledger" subtitle="Statistical observations for the selected period" className="editorial"><Insights items={clubInsights(roster,sessions,club.settings.tolerance)}/></Panel>}
    {view==='Recent sessions'&&<Panel title="Recent sessions" action={<Button asChild><Link to="/sessions">Session history</Link></Button>}><SessionList sessions={[...sessions].reverse().slice(0,8)}/></Panel>}
    <RecentSessionsTable sessions={club.sessions} players={club.players}/>
    <footer className="dashboard-footer"><span><ChartNoAxesCombined size={15}/> {totalPlay} appearances · {sessions.length?number(totalPlay/sessions.length):'—'} players per session</span><span>First {day(sessions[0]?.date)} · Latest {day(sessions.at(-1)?.date)}</span></footer>
  </>
}
function Kpi({icon,label,value,detail,financial=false,warning=false}:{icon:React.ReactNode;label:string;value:number|null;detail:string;financial?:boolean;warning?:boolean}) {
  return <div className="panel kpi"><div className="kpi-top"><span className={warning?'kpi-icon warning':'kpi-icon'}>{icon}</span><span>{label}</span></div><div className="kpi-number">{value===null?'—':<Counter value={value} format={financial?n=>number(n):n=>integer(Math.round(n))}/>}</div><p>{detail}</p></div>
}

