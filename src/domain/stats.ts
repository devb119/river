import { orderSessions, type DateRange, type Player, type Session } from './model'

export const sum = (values: number[]) => values.reduce((acc, next) => acc + next, 0)
export const mean = (values: number[]) => values.length ? sum(values) / values.length : null
export function accounting(results: Record<string, number>, tolerance = 0.0001) {
  const values = Object.values(results)
  const positive = sum(values.filter(v => v > 0))
  const negative = sum(values.filter(v => v < 0))
  const net = positive + negative
  return { positive, negative, net, movement: positive-negative, balanced: Math.abs(net) <= tolerance, count: values.length }
}
export const localDate = (date = new Date()) => [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-')
export function filterSessions(sessions: Session[], range: DateRange, now = new Date()) {
  const monthStart = (offset: number) => localDate(new Date(now.getFullYear(), now.getMonth()+offset, 1))
  const today = localDate(now)
  const monthBoundary = (months: number) => {
    const target = new Date(now.getFullYear(), now.getMonth()-months, 1)
    const end = new Date(target.getFullYear(), target.getMonth()+1, 0).getDate()
    target.setDate(Math.min(now.getDate(), end))
    return localDate(target)
  }
  let from: string | undefined
  let to: string | undefined = today
  switch (range.preset) {
    case 'all': to = undefined; break
    case 'custom': from = range.from; to = range.to; break
    case 'month': from = monthStart(0); break
    case 'previous': from = monthStart(-1); to = localDate(new Date(now.getFullYear(), now.getMonth(), 0)); break
    case 'quarter': from = monthBoundary(3); break
    case 'half': from = monthBoundary(6); break
    case 'year': from = localDate(new Date(now.getFullYear(),0,1)); break
  }
  return orderSessions(sessions.filter(s => (!from || s.date >= from) && (!to || s.date <= to)))
}
export function playerStats(player: Player, sessions: Session[]) {
  let total = 0
  let peak = 0
  let drawdown = 0
  let streak = 0
  let longestWin = 0
  let longestLoss = 0
  const entries = orderSessions(sessions).flatMap(session => {
    if (!Object.hasOwn(session.results, player.id)) return []
    const result = session.results[player.id]
    total += result
    peak = Math.max(peak,total)
    const decline = peak-total
    drawdown = Math.max(drawdown,decline)
    streak = result === 0 ? 0 : Math.sign(streak) === Math.sign(result) ? streak + Math.sign(result) : Math.sign(result)
    longestWin = Math.max(longestWin,streak)
    longestLoss = Math.max(longestLoss,-streak)
    return [{ session, date: session.date, result, total, drawdown: -decline }]
  })
  const results = entries.map(e=>e.result)
  const wins = results.filter(v=>v>0)
  const losses = results.filter(v=>v<0)
  const n = results.length
  const average = mean(results)
  const sorted = [...results].sort((a,b)=>a-b)
  const median = n ? (sorted[Math.floor((n-1)/2)]+sorted[Math.floor(n/2)])/2 : null
  const volatility = average === null ? null : Math.sqrt(sum(results.map(v=>(v-average)**2))/n)
  const byMonth = new Map<string,{month:string; total:number; count:number}>()
  for (const {date,result} of entries) {
    const month = date.slice(0,7)
    const record = byMonth.get(month) ?? {month,total:0,count:0}
    record.total += result
    record.count++
    byMonth.set(month,record)
  }
  const months = [...byMonth.values()]
  const monthRank = [...months].sort((a,b)=>b.total-a.total)
  return {
    player, total, n, wins:wins.length, losses:losses.length, evens:n-wins.length-losses.length,
    winRate: wins.length+losses.length ? wins.length/(wins.length+losses.length) : null,
    participation: sessions.length ? n/sessions.length : null, average, median,
    avgWin:mean(wins), avgLoss:mean(losses), factor:losses.length ? sum(wins)/-sum(losses) : wins.length ? Infinity : null,
    drawdown, volatility, entries, streak, longestWin, longestLoss,
    biggestWin: entries.find(e=>wins.length && e.result===Math.max(...wins)),
    biggestLoss: entries.find(e=>losses.length && e.result===Math.min(...losses)),
    months, bestMonth:monthRank[0], worstMonth:monthRank.at(-1),
    recent: [5,10,20].map(window=>({window,count:Math.min(window,n),total:sum(results.slice(-window)),average:mean(results.slice(-window))})),
  }
}
export type PlayerStats = ReturnType<typeof playerStats>
export function cumulative(sessions: Session[], players: Player[]): (Record<string,number|string> & {date:string;index:number})[] {
  const totals = Object.fromEntries(players.map(p=>[p.id,0]))
  return orderSessions(sessions).map((session,i) => {
    for (const p of players) totals[p.id] += session.results[p.id] ?? 0
    return {...totals, date:session.date, index:i+1}
  })
}
export const radarAxes = [
  ['Profitability','Total result'], ['Win frequency','Wins divided by decisive sessions'], ['Consistency','Lower population standard deviation'], ['Loss containment','Average losing result closer to zero'], ['Recent results','Average over up to 10 recorded sessions'], ['Participation','Share of club sessions played'],
] as const
function dimensions(s: PlayerStats) {
  return [s.n ? s.total : null,s.winRate,s.volatility===null ? null : -s.volatility,s.avgLoss,s.recent[1].average,s.participation]
}
export function radarScores(stats:PlayerStats[], cohort:PlayerStats[] = stats) {
  return radarAxes.map(([axis], index) => {
    const values = cohort.map(s=>dimensions(s)[index]).filter((v):v is number=>v!==null)
    return Object.fromEntries([['axis',axis],...stats.map(s=>{
      const value = dimensions(s)[index]
      if(value===null || !values.length) return [s.player.id,null]
      const min = Math.min(...values), max = Math.max(...values)
      return [s.player.id,min===max ? 50 : Math.round(100*(value-min)/(max-min))]
    })])
  })
}

