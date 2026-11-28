import { readFile, writeFile } from 'node:fs/promises'
import { readWorkbook, workbookInput, guessMapping, parseTable, backup } from '../src/domain/files'
import { accounting, playerStats } from '../src/domain/stats'
import { number } from '../src/domain/format'
import * as XLSX from 'xlsx'

const filename=process.argv[2]
if(!filename) throw Error('Usage: npm run import:workbook -- path/to/workbook.xlsx')
const workbook=readWorkbook(await readFile(filename))
const table=workbookInput(workbook)
const report=parseTable(table,guessMapping(table))
if(report.errors.length) throw Error(report.errors.join('\n'))
const {club}=report
const summary=workbook.Sheets.Summary
const expected:Record<string,number>={'Anh Tâm':2216.6,'Anh Hải':588.3,'Hiếu':167.7,'Hưng':126.73333333,'Ken':104.5,'Trình':39,'Tống Anh':8.5,'Dũng':-385.5,'Anh Việt':-442.06666667,'Đức Anh':-468.16666667,'Anh Hùng':-2006}
const summaryRows=summary ? XLSX.utils.sheet_to_json<unknown[]>(summary,{header:1,raw:true,range:'A1:O15'}) : []
console.log('Source sheets:',workbook.SheetNames.join(', '))
console.log('Summary headers:',summaryRows[0],summaryRows[1])
console.log(club.sessions.length+' sessions, '+club.players.length+' players, '+club.sessions[0]?.date+' through '+club.sessions.at(-1)?.date)
for(const player of club.players) {
  const s=playerStats(player,club.sessions)
  const source=summaryRows.find(row=>row[0]===player.name)
  console.log(player.name, s.n, s.wins+'/'+s.losses+'/'+s.evens, number(s.total,true), 'raw',s.total, 'summary:',JSON.stringify(source),
    Object.hasOwn(expected,player.name)&&Math.abs(s.total-expected[player.name])>1e-6?'DIFF vs brief':'')
}
console.log('Pot formula:',workbook.Sheets[table.title].O2?.f)
let differentPot=0
let wrongChecks=0
let netDifferences=0
for(const s of club.sessions) {
  const a=accounting(s.results,club.settings.tolerance)
  if(s.source?.pot!==undefined && Math.abs(s.source.pot-2*a.positive)>1e-6) {
    differentPot++
    console.log('Cached Pot differs from formula:',s.date,s.source.pot,2*a.positive)
  }
  if(s.source?.net!==undefined && Math.abs(s.source.net-a.net)>1e-6) netDifferences++
  if(s.source?.check && (s.source.check.toUpperCase()==='OK')!==a.balanced) wrongChecks++
  if(!a.balanced) console.log('Discrepancy:',s.date,'row',s.source?.row,'net',a.net,'source check',s.source?.check,'source Pot',s.source?.pot,'movement',a.movement)
}
const repeatedDates=[...new Set(club.sessions.map(s=>s.date))].filter(date=>club.sessions.filter(s=>s.date===date).length>1)
console.log({differentPot,wrongChecks,netDifferences,repeatedDates})
await writeFile(new URL('../history.private.json',import.meta.url),backup(club),'utf8')

