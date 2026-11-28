import { day, number, pct } from './format'
import { accounting, mean, type PlayerStats } from './stats'
import type { Session } from './model'

export interface Insight { category:string; title:string; evidence:string }
export type InsightEngine = (stats: PlayerStats) => Insight[]
export const playerInsights: InsightEngine = s => {
  if (!s.n) return [{category:'Statistical reliability',title:'No recorded participation',evidence:'There are 0 results in this date range.'}]
  const recent = s.recent[1]
  const prior = mean(s.entries.slice(0,-recent.count).map(e=>e.result))
  const observations: Insight[] = [
    {category:'Performance summary',title:s.total>=0?'Overall results at or above break-even':'Overall results below break-even',evidence:s.player.name+' recorded '+number(s.total,true)+' across '+s.n+' appearances, averaging '+number(s.average,true)+' per appearance. The median was '+number(s.median,true)+'.'},
  ]
  if (s.biggestWin) observations.push({category:'Observable strengths',title:'Largest recorded win',evidence:day(s.biggestWin.date)+' contributed '+number(s.biggestWin.result,true)+'. '+s.player.name+' won '+s.wins+' of '+(s.wins+s.losses)+' decisive sessions and recorded a longest winning streak of '+s.longestWin+'.'})
  if (s.biggestLoss) observations.push({category:'Areas to review',title:s.winRate!==null&&s.winRate>.5&&s.total<0?'Frequent wins, negative total':'Downside and variability',evidence:'The largest loss was '+number(s.biggestLoss.result,true)+' on '+day(s.biggestLoss.date)+'. Average loss was '+number(s.avgLoss,true)+(s.avgWin===null?'':' versus an average win of '+number(s.avgWin,true))+'. Peak-to-trough drawdown was '+number(s.drawdown)+'.'})
  observations.push({category:'Recent trends',title:'Latest '+recent.count+' appearances',evidence:'Recent results totaled '+number(recent.total,true)+' and averaged '+number(recent.average,true)+(prior===null?'. All '+s.n+' recorded appearances fall in this window.':' compared with '+number(prior,true)+' over the preceding '+(s.n-recent.count)+' appearances.')})
  observations.push({category:'Statistical reliability',title:s.n<10?'Small sample':'Coverage and variation',evidence:'The sample includes '+s.n+' appearances ('+pct(s.participation)+' of club sessions) and '+s.evens+' break-even results. Recorded volatility was '+number(s.volatility)+'.'+(s.n<10?' A single result has substantial influence on these figures.':'')})
  return observations
}
export function clubInsights(rows:PlayerStats[], sessions:Session[], tolerance:number): Insight[] {
  const active=rows.filter(r=>r.n>0)
  if(!active.length) return []
  const leader=[...active].sort((a,b)=>b.total-a.total)[0]
  const contrast=active.filter(s=>s.winRate!==null&&s.n>=5).sort((a,b)=>b.winRate!-a.winRate!)[0]
  const risk=[...active].sort((a,b)=>b.drawdown-a.drawdown)[0]
  const small=active.filter(s=>s.n<10).length
  const outliers=sessions.filter(s=>!accounting(s.results,tolerance).balanced)
  const latest=leader.recent[1]
  return [
    {category:'Table leader',title:leader.player.name+' leads the standings',evidence:number(leader.total,true)+' across '+leader.n+' appearances, with '+number(latest.total,true)+' from the most recent '+latest.count+'.'},
    ...(contrast?[{category:'Winning frequency',title:contrast.player.name+' wins most often',evidence:pct(contrast.winRate)+' across '+(contrast.wins+contrast.losses)+' decisive sessions and '+number(contrast.total,true)+' overall. Average win '+number(contrast.avgWin,true)+', average loss '+number(contrast.avgLoss,true)+'.'}]:[]),
    {category:'Variability',title:'Largest recorded drawdown',evidence:risk.player.name+' fell '+number(risk.drawdown)+' from a cumulative peak. Their session standard deviation was '+number(risk.volatility)+' over '+risk.n+' appearances.'},
    {category:'Record integrity',title:outliers.length+' accounting '+(outliers.length===1?'discrepancy':'discrepancies'),evidence:outliers.length ? outliers.map(s=>day(s.date)+' ('+number(accounting(s.results,tolerance).net,true)+')').join(', ')+'. '+small+' players had fewer than 10 appearances.' : 'All '+sessions.length+' sessions balance within the configured tolerance. '+small+' players had fewer than 10 appearances.'},
  ]
}

