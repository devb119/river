import { readFileSync } from 'node:fs'
import { describe,expect,it } from 'vitest'
import * as XLSX from 'xlsx'
import { backup,csv,excel,guessMapping,mergeClub,parseTable,readBackup,readWorkbook,sessionRows,workbookInput } from './files'
import { emptyClub } from './model'
import { accounting,playerStats } from './stats'

const rows=[['Date','Đức Anh','Hiếu','Double check','Pot'],['2026-07-24',0,null,'OK',7],['2026-07-24',-140,null,'OK',0],['2026-07-24',-140,null,'OK',0]] as const
const table={title:'Daily Input',rows:rows.map(r=>[...r])}
const report=parseTable(table,guessMapping(table))
describe('workbook transfer',()=>{
  it('reads a dated source workbook with duplicates and break-even participation',()=>{
    const worksheet=XLSX.utils.aoa_to_sheet([['Ngày chơi','Đức Anh','Hiếu','Tổng ngày','Double check','Pot'],[46227,0,null,-140,'OK',100],[46227,-140]])
    const workbook=XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(workbook,worksheet,'Daily Input')
    const input=workbookInput(readWorkbook(XLSX.write(workbook,{bookType:'xlsx',type:'array'})))
    const {club,errors}=parseTable(input,guessMapping(input))
    expect(errors).toEqual([])
    expect(club.sessions[0].date).toBe(club.sessions[1].date)
    expect(club.sessions[0].results[club.players[0].id]).toBe(0)
    expect(club.sessions[0].results[club.players[1].id]).toBeUndefined()
    expect(club.sessions[0].source?.pot).toBe(100)
  })
  it('preserves IDs, duplicate dates, notes, values and zero vs blank through Excel',()=>{
    expect(report.errors).toEqual([])
    const [one,two,three]=report.club.sessions
    expect(new Set([one.id,two.id,three.id]).size).toBe(3)
    one.resultNotes={[report.club.players[0].id]:'Đã xác nhận'}
    one.notes='Checked'
    const input=workbookInput(readWorkbook(excel(report.club)))
    expect(parseTable(input,guessMapping(input)).club).toEqual(report.club)
  })
  it('round trips raw results and multiline notes through UTF-8 CSV',()=>{
    const sample=structuredClone(report.club)
    sample.sessions[0].notes='Note "quoted", with comma\nand new line'
    const input=workbookInput(readWorkbook(new TextEncoder().encode('\uFEFF'+csv(sessionRows(sample)))))
    expect(parseTable(input,guessMapping(input)).club).toEqual(sample)
  })
  it('validates and restores the complete JSON backup',()=>{
    const sample=structuredClone(report.club)
    sample.players[0].observations['General notes']='Hand reviewed'
    expect(readBackup(backup(sample))).toEqual(sample)
    expect(()=>readBackup(JSON.stringify({...sample,sessions:[sample.sessions[0],sample.sessions[0]]}))).toThrow('session')
    expect(()=>readBackup(JSON.stringify({...sample,sessions:[{...sample.sessions[0],results:{missing:0}}]}))).toThrow('session')
  })
  it('detects repeated imports without collapsing intentional repeated dates',()=>{
    expect(mergeClub(emptyClub,report.club).club.sessions).toHaveLength(3)
    expect(mergeClub(report.club,report.club).duplicates).toBe(3)
    const altered=structuredClone(report.club)
    altered.sessions[0].results[altered.players[0].id]=100
    expect(mergeClub(report.club,altered).conflicts).toHaveLength(1)
  })
  it('rejects unknown dates and malformed amounts',()=>{
    const broken={title:'Daily Input',rows:[['Date','Ken'],['2026-02-31',20],['2026-08-04','n/a']]}
    expect(parseTable(broken,guessMapping(broken)).errors).toHaveLength(2)
  })
})
const workbook=process.env.RIVER_SOURCE_WORKBOOK
it.skipIf(!workbook)('reconciles all raw baseline player totals, counts and accounting',()=>{
  const input=workbookInput(readWorkbook(readFileSync(workbook!)))
  const {club,errors}=parseTable(input,guessMapping(input))
  expect(errors).toEqual([])
  expect(club.sessions).toHaveLength(78)
  expect(club.players).toHaveLength(11)
  const baseline:Record<string,[number,number]>={'Anh Tâm':[2216.6,69],'Anh Hải':[588.3,55],'Hiếu':[167.7,63],'Hưng':[126.73333333,67],'Ken':[104.5,75],'Trình':[39,43],'Tống Anh':[8.5,40],'Dũng':[-385.5,61],'Anh Việt':[-442.06666667,76],'Đức Anh':[-468.16666667,78],'Anh Hùng':[-2006,78]}
  for(const p of club.players) {
    const s=playerStats(p,club.sessions)
    expect(s.total).toBeCloseTo(baseline[p.name][0],7)
    expect(s.n).toBe(baseline[p.name][1])
  }
  const flagged=club.sessions.filter(s=>!accounting(s.results).balanced)
  expect(flagged.map(s=>s.date)).toEqual(['2025-12-11','2026-03-09','2026-03-22','2026-04-01','2026-07-24'])
  expect(accounting(flagged.at(-1)!.results).net).toBe(-140)
  expect(new Set(club.sessions.map(s=>s.date)).size).toBe(76)
})

