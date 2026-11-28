import { useState, type CSSProperties } from 'react'
import { Grid2X2, List, Plus, Spade } from 'lucide-react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { useClub } from '../data/club'
import { searchKey } from '../domain/model'
import { pct } from '../domain/format'
import type { PlayerStats } from '../domain/stats'
import { Avatar, Button, Empty, FormDots, Money, PageTitle, SearchBox } from '../ui/components'
import { Spark } from '../ui/charts'
import { Leaderboard } from './Summary'
import { PlayerEditor } from './Settings'

export function PlayerCard({row,index=0}:{row:PlayerStats;index?:number}) {
  return <motion.div initial={{opacity:0,y:7}} animate={{opacity:1,y:0}} transition={{duration:.22,delay:Math.min(index,8)*.025}} className="player-card-wrap">
    <Link className="player-card" to={'/players/'+row.player.id} style={{'--player':row.player.color} as CSSProperties}>
      <div className="card-emblem" aria-hidden="true"><Spade/></div>
      <div className="player-card-identity"><Avatar player={row.player} large/><div><h2>{row.player.name}</h2>{row.player.nickname&&<p>{row.player.nickname}</p>}</div></div>
      <div className="player-card-result"><span className="eyebrow">NET RESULT</span><strong><Money value={row.n?row.total:null}/></strong></div>
      <Spark values={row.entries.map(e=>e.total)} color={row.player.color} height={45}/>
      <div className="player-card-stats"><div><span>Win rate</span><strong>{pct(row.winRate)}</strong></div><div><span>Played</span><strong>{row.n}</strong></div><div><span>Avg. result</span><strong><Money value={row.average}/></strong></div></div>
      <div className="player-card-foot"><span>Recent form</span><FormDots values={row.entries.slice(-5).map(e=>e.result)}/></div>
    </Link>
  </motion.div>
}
export default function Players() {
  const {roster,canEdit}=useClub()
  const [query,setQuery]=useState('')
  const [sort,setSort]=useState('result')
  const [cards,setCards]=useState(true)
  const [adding,setAdding]=useState(false)
  const filtered=roster.filter(s=>searchKey(s.player.name+' '+s.player.nickname).includes(searchKey(query))).sort((a,b)=>
    sort==='name'?a.player.name.localeCompare(b.player.name,'vi'):sort==='played'?b.n-a.n:sort==='rate'?(b.winRate??-1)-(a.winRate??-1):b.total-a.total)
  return <>
    <PageTitle tag="THE ROSTER" title="Players" description="Explore results and profiles for every player at the table." actions={canEdit&&<Button variant="primary" onClick={()=>setAdding(true)}><Plus size={18}/> Add player</Button>}/>
    <div className="toolbar list-toolbar"><SearchBox label="Find a player" value={query} onChange={setQuery}/><div className="toolbar"><select aria-label="Sort players" value={sort} onChange={e=>setSort(e.target.value)}><option value="result">Net result</option><option value="rate">Win rate</option><option value="played">Sessions played</option><option value="name">Name</option></select><div className="segmented"><button aria-label="Card view" aria-pressed={cards} onClick={()=>setCards(true)}><Grid2X2 size={17}/></button><button aria-label="Table view" aria-pressed={!cards} onClick={()=>setCards(false)}><List size={18}/></button></div></div></div>
    {filtered.length?cards?<div className="player-grid">{filtered.map((row,i)=><PlayerCard key={row.player.id} row={row} index={i}/>)}</div>:<Leaderboard rows={filtered}/>:<Empty title={query?'No matching players':'No players yet'} text={query?'Try another spelling or search for a nickname.':'Import club history or add the first player.'}/>}
    {adding&&<PlayerEditor onClose={()=>setAdding(false)}/>}
  </>
}

