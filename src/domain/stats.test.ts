import { describe, expect, it } from 'vitest'
import { createPlayer, type Session } from './model'
import { accounting, cumulative, filterSessions, playerStats, radarScores } from './stats'

const anh=createPlayer('Anh Tâm',0,'anh')
const ken=createPlayer('Ken',1,'ken')
const make=(i:number,results:Session['results'],date='2026-07-24'):Session=>({id:'s'+i,date,order:i,notes:'',results})
const sessions=[make(4,{anh:20}),make(2,{ken:0}),make(3,{anh:0}),make(1,{anh:-10}),make(6,{anh:-5},'2026-08-04'),make(5,{anh:10})]
describe('statistics',()=>{
  it('keeps stable cumulative results when dates repeat',()=>{
    expect(cumulative(sessions,[anh]).map(row=>row.anh)).toEqual([-10,-10,-10,10,20,15])
    expect(playerStats(anh,sessions).entries.map(e=>e.session.id)).toEqual(['s1','s3','s4','s5','s6'])
  })
  it('counts zero participation in averages but excludes it from win rate',()=>{
    const s=playerStats(anh,sessions)
    expect([s.n,s.wins,s.losses,s.evens,s.total,s.average,s.winRate]).toEqual([5,2,2,1,15,3,.5])
    expect(s.participation).toBe(5/6)
    expect(playerStats(ken,sessions).winRate).toBeNull()
    expect(playerStats(ken,sessions).n).toBe(1)
  })
  it('computes profit factor and handles zero denominators',()=>{
    expect(playerStats(anh,sessions).factor).toBe(2)
    expect(playerStats(anh,[make(1,{anh:3})]).factor).toBe(Infinity)
    expect(playerStats(anh,[make(1,{anh:-3})]).factor).toBe(0)
    expect(playerStats(ken,sessions).factor).toBeNull()
  })
  it('includes the initial balance in drawdown and resets streaks on break-even',()=>{
    const s=playerStats(anh,sessions)
    expect(s.drawdown).toBe(10)
    expect([s.longestWin,s.longestLoss,s.streak]).toEqual([2,1,-1])
    expect(playerStats(anh,[make(1,{anh:10}),make(2,{}),make(3,{anh:10}),make(4,{anh:0}),make(5,{anh:10})]).longestWin).toBe(2)
  })
  it('groups appearances and totals by month, preserving zero rows',()=>{
    expect(playerStats(anh,sessions).months).toEqual([{month:'2026-07',total:20,count:4},{month:'2026-08',total:-5,count:1}])
  })
  it('handles date filters, inclusive ranges and empty samples',()=>{
    const now=new Date(2026,7,31)
    expect(filterSessions(sessions,{preset:'previous'},now)).toHaveLength(5)
    expect(filterSessions(sessions,{preset:'custom',from:'2026-07-24',to:'2026-07-24'},now)).toHaveLength(5)
    expect(filterSessions(sessions,{preset:'custom',from:'2026-08-31'},now)).toHaveLength(0)
    expect(filterSessions([make(1,{},'2026-02-28'),make(2,{},'2026-03-01')],{preset:'half'},now)).toHaveLength(2)
    expect(playerStats(anh,[]).average).toBeNull()
  })
  it('recomputes accounting with a configurable tolerance',()=>{
    expect(accounting({anh:60,ken:-200})).toEqual({positive:60,negative:-200,net:-140,movement:260,balanced:false,count:2})
    expect(accounting({anh:.1+.2,ken:-.3}).balanced).toBe(true)
    expect(accounting({anh:2,ken:-1.95},.04).balanced).toBe(false)
    expect(accounting({anh:2,ken:-1.95},.06).balanced).toBe(true)
  })
  it('normalizes radar bounds and represents missing axes',()=>{
    const rows=[playerStats(anh,sessions),playerStats(ken,sessions)]
    const scores=radarScores(rows)
    expect(scores[0]).toEqual({axis:'Profitability',anh:100,ken:0})
    expect(scores[1].ken).toBeNull()
  })
})

