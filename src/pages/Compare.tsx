import { useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { useClub } from '../data/club'
import { number, pct } from '../domain/format'
import { playerStats, type PlayerStats } from '../domain/stats'
import { CumulativeChart, RadarView, SeriesChart } from '../ui/charts'
import { Avatar, Empty, Help, Money, PageTitle, Panel } from '../ui/components'

const metrics: {name:string; show:(s:PlayerStats)=>React.ReactNode}[]=[
  {name:'Net result',show:s=><Money value={s.n?s.total:null}/>},{name:'Win rate',show:s=>pct(s.winRate)},
  {name:'Average result',show:s=><Money value={s.average}/>},{name:'Profit factor',show:s=>number(s.factor)},
  {name:'Volatility',show:s=>number(s.volatility)},{name:'Maximum drawdown',show:s=>s.n?number(s.drawdown):'—'},
  {name:'Participation',show:s=>s.n+' played · '+pct(s.participation)},
  {name:'Average win',show:s=><Money value={s.avgWin}/>},{name:'Average loss',show:s=><Money value={s.avgLoss}/>},
]
export default function Compare() {
  const {roster,sessions}=useClub()
  const [selected,setSelected]=useState(()=>[...roster].sort((a,b)=>b.total-a.total).slice(0,2).map(s=>s.player.id))
  const [shared,setShared]=useState(false)
  const players=selected.flatMap(id=>{const p=roster.find(s=>s.player.id===id)?.player;return p?[p]:[]})
  const scope=shared?sessions.filter(s=>players.every(p=>Object.hasOwn(s.results,p.id))):sessions
  const rows=players.map(p=>playerStats(p,scope))
  const scaleCohort=shared?roster.map(s=>playerStats(s.player,scope)):roster
  const months=[...new Set(rows.flatMap(r=>r.months.map(m=>m.month)))].sort()
  const monthly=months.map(month=>({month,...Object.fromEntries(rows.map(r=>[r.player.id,r.months.find(m=>m.month===month)?.total??null]))}))
  return <><PageTitle tag="SIDE BY SIDE" title="Compare players" description="Compare results, participation and variability across player records."/>
    <Panel title="Choose players" action={<label className="check-label"><input type="checkbox" checked={shared} onChange={e=>setShared(e.target.checked)}/> Shared sessions only <Help text="Shared-session metrics describe results when all selected players recorded an appearance. Each result reflects the whole table."/></label>}>
      <div className="picker">{roster.map(({player:p})=><button key={p.id} aria-pressed={selected.includes(p.id)} style={{'--player':p.color} as CSSProperties} onClick={()=>setSelected(selected.includes(p.id)?selected.filter(id=>id!==p.id):[...selected,p.id])}><Avatar player={p}/>{p.name}</button>)}</div>
      {shared&&players.length>=2&&<p className="muted small">{scope.length} shared sessions. These results measure performance at the whole table. Direct head-to-head performance requires hand-level evidence.</p>}
    </Panel>
    {players.length<2?<Panel><Empty title="Select at least two players" text="Use the roster above to start a comparison."/></Panel>:<>
      {players.length===2&&<div className="versus"><span className="versus-badge">VS</span>{rows.map(s=><Link key={s.player.id} to={'/players/'+s.player.id} className="versus-player" style={{'--player':s.player.color} as CSSProperties}><Avatar player={s.player} large/><div><h2>{s.player.name}</h2><Money value={s.n?s.total:null}/></div></Link>)}</div>}
      <div className="split-grid"><Panel title="Cumulative results" subtitle={scope.length+' sessions in this comparison'}><CumulativeChart sessions={scope} players={players}/></Panel><Panel title="Performance radar"><RadarView rows={rows} cohort={scaleCohort}/></Panel></div>
      <Panel title="Performance metrics"><div className="table-scroll"><table className="data-table"><thead><tr><th>Statistic</th>{players.map(p=><th key={p.id}>{p.name}</th>)}</tr></thead><tbody>{metrics.map(m=><tr key={m.name}><th scope="row">{m.name}</th>{rows.map(s=><td key={s.player.id}>{m.show(s)}</td>)}</tr>)}</tbody></table></div></Panel>
      <Panel title="Monthly results"><SeriesChart data={monthly} x="month" kind="bar" series={players.map(p=>({key:p.id,name:p.name,color:p.color}))}/></Panel>
    </>}
  </>
}

