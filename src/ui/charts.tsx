import { useId, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Line, LineChart, Pie, PieChart, PolarAngleAxis, PolarGrid, PolarRadiusAxis, Radar, RadarChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from 'recharts'
import { useReducedMotion } from 'motion/react'
import { day, monthLabel, number, pct } from '../domain/format'
import { cumulative, radarAxes, radarScores, type PlayerStats } from '../domain/stats'
import type { Player, Session } from '../domain/model'
import { Avatar, Empty, Help } from './components'

type Datum = Record<string,number|string|null|undefined>
type DataSeries = {key:string;name:string;color:string}
const grid='var(--line)'
const tick={fill:'var(--muted)',fontSize:11,fontFamily:'JetBrains Mono'}
const tooltipStyles={contentStyle:{background:'var(--popover)',border:'1px solid var(--line-strong)',borderRadius:12,color:'var(--text)'},labelStyle:{color:'var(--muted)'},itemStyle:{color:'var(--text)'}}
const abbreviated=(value:number)=>Intl.NumberFormat('en-AU',{notation:'compact',maximumFractionDigits:1}).format(value)
const timestamp=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)?day(value,true):/^\d{4}-\d{2}$/.test(value)?monthLabel(value):value

export function Spark({values,color='var(--accent)',height=42}:{values:number[];color?:string;height?:number}) {
  if(!values.length) return <div className="spark-empty" style={{height}}/>
  const width=120, padding=4, min=Math.min(...values,0), max=Math.max(...values,0)
  const points=values.map((v,i)=>[(values.length===1?width/2:padding+i*(width-padding*2)/(values.length-1)),height-padding-(v-min)/(max-min||1)*(height-padding*2)])
  const path=points.map(([x,y])=>x+','+y).join(' ')
  return <svg className="spark" height={height} width="100%" viewBox={'0 0 '+width+' '+height} preserveAspectRatio="none" aria-hidden="true">
    <polygon points={points[0][0]+','+height+' '+path+' '+points.at(-1)![0]+','+height} fill={color} opacity=".12"/>
    <polyline fill="none" stroke={color} strokeWidth="1.6" vectorEffect="non-scaling-stroke" points={path}/>
    {points.length===1&&<circle cx={points[0][0]} cy={points[0][1]} r="2.5" fill={color}/>}
  </svg>
}
export function Activity({sessions}:{sessions:Session[]}) {
  const count=new Map<string,number>()
  for(const s of sessions) {const key=s.date.slice(0,7);count.set(key,(count.get(key)??0)+1)}
  const months=[...count].slice(-12)
  const max=Math.max(...months.map(([,n])=>n),1)
  return <div className="activity" aria-label="Recorded sessions by month">{months.map(([month,n])=><span key={month} title={monthLabel(month)+': '+n+' sessions'} style={{height:Math.max(10,n/max*100)+'%'}}/>)}</div>
}
export function SeriesChart({data,series,x='date',kind='line',height=300,signColors=false}:{data:Datum[];series:DataSeries[];x?:string;kind?:'line'|'area'|'bar';height?:number;signColors?:boolean}) {
  const gradient=useId().replaceAll(':','')
  const reduced=useReducedMotion()
  if(!data.length||!series.length) return <Empty title="No chart data" text="Select players or a date range with recorded results."/>
  const axes=[<CartesianGrid key="grid" stroke={grid} strokeDasharray="3 5" vertical={false}/>,<XAxis key="x" dataKey={x} tick={tick} tickLine={false} axisLine={false} tickMargin={10} minTickGap={20} tickFormatter={timestamp}/>,<YAxis key="y" tick={tick} width={46} tickLine={false} axisLine={false} tickFormatter={abbreviated}/>,<Tooltip key="tip" {...tooltipStyles} labelFormatter={v=>timestamp(String(v))} formatter={(v:number,n)=>[number(v),n]}/>,<ReferenceLine key="zero" y={0} stroke="var(--line-strong)" strokeWidth={1.4}/>]
  const margin={top:12,right:16,left:0,bottom:0}
  return <div className="chart-frame" style={{height}}><ResponsiveContainer width="100%" height="100%" minWidth={0}>
    {kind==='bar'?<BarChart data={data} margin={margin}>{axes}{series.map(s=><Bar key={s.key} dataKey={s.key} name={s.name} fill={s.color} radius={[3,3,0,0]} maxBarSize={36} isAnimationActive={!reduced} animationDuration={450}>{signColors&&data.map((row,i)=><Cell key={i} fill={Number(row[s.key])<0?'var(--red)':Number(row[s.key])>0?s.color:'var(--muted)'}/>)}</Bar>)}</BarChart>:
    kind==='area'?<AreaChart data={data} margin={margin}>{axes}<defs>{series.map((s,i)=><linearGradient key={s.key} id={gradient+i} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={.35}/><stop offset="100%" stopColor={s.color} stopOpacity={.015}/></linearGradient>)}</defs>{series.map((s,i)=><Area key={s.key} type="monotone" dataKey={s.key} name={s.name} stroke={s.color} fill={'url(#'+gradient+i+')'} strokeWidth={2.4} dot={false} activeDot={{r:4}} isAnimationActive={!reduced} animationDuration={500}/>)}</AreaChart>:
    <LineChart data={data} margin={margin}>{axes}{series.map(s=><Line key={s.key} type="linear" dataKey={s.key} name={s.name} stroke={s.color} strokeWidth={2} dot={data.length===1} activeDot={{r:4}} isAnimationActive={!reduced} animationDuration={500}/>)}</LineChart>}
  </ResponsiveContainer></div>
}
export function CumulativeChart({sessions,players}:{sessions:Session[];players:Player[]}) {
  const [hidden,setHidden]=useState<string[]>([])
  const [focus,setFocus]=useState<string|null>(null)
  const shown=players.filter(p=>!hidden.includes(p.id)&&(!focus||focus===p.id))
  return <><SeriesChart data={cumulative(sessions,shown)} series={shown.map(p=>({key:p.id,name:p.name,color:p.color}))}/>
    <div className="chart-legend">{players.map(p=><button key={p.id} aria-pressed={shown.some(s=>s.id===p.id)} className={shown.some(s=>s.id===p.id)?'':'is-muted'} onClick={()=>{setFocus(null);setHidden(hidden.includes(p.id)?hidden.filter(id=>id!==p.id):[...hidden,p.id])}}><i style={{background:p.color}}/>{p.name}</button>)}</div>
    {players.length>1&&<div className="chart-tools"><label>Focus on <select value={focus??''} onChange={e=>{setHidden([]);setFocus(e.target.value||null)}}><option value="">All visible players</option>{players.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><button className="text-button" onClick={()=>{setHidden([]);setFocus(null)}}>Show all</button></div>}
  </>
}
export function Diverging({rows}:{rows:PlayerStats[]}) {
  const data=rows.filter(s=>s.n).map(s=>({name:s.player.name,total:s.total}))
  return data.length?<div className="chart-frame" style={{height:Math.max(210,data.length*26)}}><ResponsiveContainer><BarChart layout="vertical" data={data} margin={{right:10}}><CartesianGrid horizontal={false} stroke={grid} strokeDasharray="3 5"/><XAxis type="number" tick={tick} axisLine={false} tickLine={false} tickFormatter={abbreviated}/><YAxis type="category" dataKey="name" width={86} tick={tick} tickLine={false} axisLine={false}/><ReferenceLine x={0} stroke="var(--line-strong)"/><Tooltip {...tooltipStyles} formatter={(v:number)=>[number(v,true),'Net result']}/><Bar dataKey="total" radius={3} barSize={11} isAnimationActive={false}>{data.map(d=><Cell key={d.name} fill={d.total<0?'var(--red)':'var(--accent)'}/>)}</Bar></BarChart></ResponsiveContainer></div>:<Empty/>
}
export function Outcomes({wins,losses,evens}:{wins:number;losses:number;evens:number}) {
  const data=[{name:'Wins',value:wins,color:'var(--accent)'},{name:'Losses',value:losses,color:'var(--red)'},{name:'Break-even',value:evens,color:'var(--gold)'}]
  return wins+losses+evens?<div className="outcomes"><div className="donut"><ResponsiveContainer><PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius="65%" outerRadius="90%" paddingAngle={2} isAnimationActive={false}>{data.map(d=><Cell key={d.name} fill={d.color} stroke="none"/>)}</Pie><Tooltip {...tooltipStyles}/></PieChart></ResponsiveContainer><div className="donut-core"><strong>{wins+losses+evens}</strong><span>Results</span></div></div><div>{data.map(d=><p key={d.name}><i style={{background:d.color}}/>{d.name}<strong>{d.value}</strong></p>)}</div></div>:<Empty/>
}
export function PerformanceScatter({rows}:{rows:PlayerStats[]}) {
  const active=rows.filter(s=>s.winRate!==null && s.average!==null)
  return active.length?<div className="chart-frame" style={{height:285}}><ResponsiveContainer><ScatterChart margin={{right:16,bottom:17}}>
    <CartesianGrid stroke={grid} strokeDasharray="3 5"/><XAxis dataKey="winRate" name="Win rate" type="number" domain={[0,1]} tick={tick} tickFormatter={pct} label={{value:'Win rate',position:'bottom',fill:'var(--muted)',fontSize:12}}/>
    <YAxis dataKey="average" name="Average result" type="number" tick={tick} width={46}/><ReferenceLine y={0} stroke="var(--line-strong)"/>
    <Tooltip {...tooltipStyles} content={({active,payload})=>active&&payload?.length?<div className="chart-tooltip"><strong>{payload[0].payload.name}</strong><span>{pct(payload[0].payload.winRate)} wins · {number(payload[0].payload.average,true)} average</span></div>:null}/>
    <Scatter data={active.map(s=>({name:s.player.name,winRate:s.winRate,average:s.average}))} isAnimationActive={false}>{active.map(s=><Cell key={s.player.id} fill={s.player.color}/>)}</Scatter>
  </ScatterChart></ResponsiveContainer></div>:<Empty/>
}
export function RadarView({rows,cohort=rows}:{rows:PlayerStats[];cohort?:PlayerStats[]}) {
  if(!rows.some(s=>s.n)) return <Empty/>
  return <><div className="chart-frame" style={{height:244}}><ResponsiveContainer><RadarChart data={radarScores(rows,cohort)} outerRadius="58%"><PolarGrid stroke="var(--line-strong)"/><PolarAngleAxis dataKey="axis" tick={{fill:'var(--muted)',fontSize:10}}/><PolarRadiusAxis domain={[0,100]} tick={false} axisLine={false}/><Tooltip {...tooltipStyles}/>{rows.map(s=><Radar key={s.player.id} dataKey={s.player.id} name={s.player.name} stroke={s.player.color} fill={s.player.color} fillOpacity={.17} isAnimationActive={false}/>)}</RadarChart></ResponsiveContainer></div>
    <details className="metric-explainer"><summary>How the radar is calculated</summary><p>Each measure is min–max normalized to 0–100 among club players in this date range. Ties across the entire cohort score 50. Missing values have no score. The axes describe recorded performance and depend on the size and context of the sample.</p><ul>{radarAxes.map(([axis,description])=><li key={axis}>{axis} <Help text={description}/></li>)}</ul></details></>
}
function heatStyle(value:number,scale:number) {
  return {background:value===0?'var(--surface-2)':('color-mix(in srgb, '+(value>0?'var(--accent)':'var(--red)')+' '+(14+Math.round(Math.abs(value)/scale*51))+'%, var(--surface))')}
}
export function MonthlyHeat({rows}:{rows:PlayerStats[]}) {
  const months=[...new Set(rows.flatMap(s=>s.months.map(m=>m.month)))].sort()
  const max=Math.max(1,...rows.flatMap(s=>s.months.map(m=>Math.abs(m.total))))
  return months.length?<div className="table-scroll"><table className="heat-table"><thead><tr><th>Player</th>{months.map(m=><th key={m}>{monthLabel(m)}</th>)}</tr></thead><tbody>{rows.map(s=><tr key={s.player.id}><th><Avatar player={s.player}/> {s.player.name}</th>{months.map(m=>{const v=s.months.find(r=>r.month===m);return <td key={m} style={v?heatStyle(v.total,max):undefined} title={v?number(v.total,true)+' in '+v.count+' sessions':'No play'}>{v?number(v.total,true):'—'}</td>})}</tr>)}</tbody></table></div>:<Empty/>
}
export function CalendarHeat({stats}:{stats:PlayerStats}) {
  const dates=new Map<string,{total:number;count:number}>()
  for(const e of stats.entries) {const slot=dates.get(e.date)??{total:0,count:0};dates.set(e.date,{total:slot.total+e.result,count:slot.count+1})}
  const max=Math.max(1,...[...dates.values()].map(v=>Math.abs(v.total)))
  if(!dates.size) return <Empty/>
  return <div className="calendar-heat">{stats.months.map(({month})=>{
    const [y,m]=month.split('-').map(Number)
    const length=new Date(Date.UTC(y,m,0)).getUTCDate()
    const offset=(new Date(Date.UTC(y,m-1,1)).getUTCDay()+6)%7
    return <div key={month}><h3>{monthLabel(month)}</h3><div className="calendar-days">{Array.from({length:offset},(_,i)=><span key={'gap'+i}/>)}{Array.from({length},(_,i)=>{
      const d=month+'-'+String(i+1).padStart(2,'0'), v=dates.get(d)
      return <span key={d} style={v?heatStyle(v.total,max):undefined} title={day(d)+': '+(v?number(v.total,true)+' across '+v.count+' sessions':'No play')}>{i+1}</span>
    })}</div></div>
  })}</div>
}

