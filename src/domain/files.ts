import { isObject, validId } from './backup'
export { backup, readBackup } from './backup'
import * as XLSX from 'xlsx'
import { accounting } from './stats'
import { colors, createPlayer, emptyClub, isISO, orderSessions, playerKey, type Club, type Session } from './model'

type Cell = string | number | boolean | Date | null
export interface SheetInput { title: string; rows: Cell[][]; date1904?: boolean }
export interface Mapping { header: number; date: number; players: number[] }
export interface ImportReport { club: Club; errors: string[]; warnings: string[] }
const metadata = ['session id','session order','notes','tổng ngày','double check','pot','__source row','__result notes']
const getText = (value:Cell|undefined) => value == null ? '' : String(value).trim()
const blank = (value:Cell|undefined) => value == null || typeof value==='string' && value.trim()===''
const toNum = (value:Cell|undefined) => typeof value==='number' ? value : typeof value==='string' && /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(value.trim()) ? Number(value) : NaN

export function readWorkbook(bytes: ArrayBuffer|Uint8Array) {
  return XLSX.read(bytes,{type:'array',raw:true,cellFormula:true})
}
export function workbookInput(workbook:XLSX.WorkBook, title = workbook.SheetNames.find(s=>playerKey(s)==='daily input') ?? workbook.SheetNames[0]): SheetInput {
  if (!title || !workbook.Sheets[title]) throw Error('The workbook has no readable worksheets.')
  const sheet=workbook.Sheets[title]
  const extent=XLSX.utils.decode_range(sheet['!ref'] ?? 'A1')
  if(extent.e.r>100000 || extent.e.c>300) throw Error('The worksheet exceeds 100,001 rows or 301 columns.')
  return { title,rows:XLSX.utils.sheet_to_json(sheet,{header:1,raw:true,defval:null,blankrows:true,range:{s:{r:0,c:0},e:extent.e}}), date1904:!!workbook.Workbook?.WBProps?.date1904 }
}
export function guessMapping(input:SheetInput, header=0):Mapping {
  const headings=(input.rows[header]??[]).map(v=>playerKey(getText(v)))
  const date=headings.findIndex(v=>['date','session date','session_date','ngày chơi','ngày'].includes(v))
  return {header,date:Math.max(date,0),players:headings.flatMap((v,i)=>v&&i!==Math.max(date,0)&&!metadata.includes(v)?[i]:[])}
}
function readDate(value: Cell|undefined, date1904?:boolean) {
  if(typeof value==='number') {
    const parts=XLSX.SSF.parse_date_code(value,{date1904})
    return parts ? [parts.y,String(parts.m).padStart(2,'0'),String(parts.d).padStart(2,'0')].join('-') : ''
  }
  if(value instanceof Date && !Number.isNaN(+value)) return value.toISOString().slice(0,10)
  return getText(value)
}
function transferId(text:string, position:number) {
  // Two independent 32-bit hashes yield stable UUID-shaped identifiers for mapped rows.
  let a=2166136261, b=0x9e3779b9
  for (const char of text) {
    const point=char.codePointAt(0)!
    a=Math.imul(a^point,16777619)
    b=Math.imul(b^point,2246822519)
  }
  const hex=(n:number)=>((n>>>0).toString(16).padStart(8,'0'))
  return hex(a)+'-'+hex(b).slice(0,4)+'-4'+hex(b).slice(5)+'-8'+hex(a).slice(5)+'-'+hex(position)+hex(b).slice(-4)
}

export function parseTable(input:SheetInput, mapping:Mapping, current:Club=emptyClub):ImportReport {
  const errors:string[]=[], warnings:string[]=[]
  const headings=input.rows[mapping.header] ?? []
  const existing=new Map(current.players.map(p=>[playerKey(p.name),p]))
  const keys=new Set<string>()
  if (!headings.length || mapping.date>=headings.length || !mapping.players.length || mapping.players.includes(mapping.date)) errors.push('Map a date column and at least one player column.')
  const players=mapping.players.map((column,i)=>{
    const name=getText(headings[column]).normalize('NFC')
    const key=playerKey(name)
    if(!name || keys.has(key)) errors.push('Blank or repeated player heading in column '+(column+1)+'.')
    keys.add(key)
    return existing.get(key) ?? createPlayer(name,i,transferId(key,0))
  })
  const col=(name:string)=>headings.findIndex(c=>playerKey(getText(c))===name)
  const indexes={order:col('session order'), id:col('session id'), notes:col('notes'), pot:col('pot'), check:col('double check'), net:col('tổng ngày'), row:col('__source row'), resultNotes:col('__result notes')}
  const dates=new Map<string,number>()
  const ids=new Set<string>()
  const sessions:Session[]=[]
  input.rows.slice(mapping.header+1).forEach((row,i)=>{
    const line=mapping.header+i+2
    const hasResults=mapping.players.some(p=>!blank(row[p]))
    const dateValue=row[mapping.date]
    if(blank(dateValue) && !hasResults) return
    const date=readDate(dateValue,input.date1904)
    if(!isISO(date)) { errors.push('Row '+line+' has an invalid date. Use an Excel date or YYYY-MM-DD.'); return }
    const occurrence=(dates.get(date)??0)+1
    dates.set(date,occurrence)
    const results:Session['results']={}
    mapping.players.forEach((column,p)=>{
      if(blank(row[column])) return
      const value = toNum(row[column])
      if(!Number.isFinite(value)) {errors.push('Row '+line+' has a non-numeric result for '+players[p].name+'.');return}
      results[players[p].id]=value
    })
    const externalId=getText(row[indexes.id])
    const identity=JSON.stringify([date,players.flatMap(p=>Object.hasOwn(results,p.id)?[[playerKey(p.name),results[p.id]]]:[]).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))])
    const id=externalId || transferId(identity,occurrence)
    if(!validId(id) || ids.has(id)) errors.push('Row '+line+' has an invalid or repeated session ID.')
    ids.add(id)
    const source:NonNullable<Session['source']>={}
    for(const name of ['net','pot','row'] as const) {
      const value=toNum(row[indexes[name]])
      if(Number.isFinite(value)) source[name]=value
    }
    const check=getText(row[indexes.check])
    if(check) source.check=check
    if(playerKey(input.title)==='daily input' && indexes.id<0) source.row=line
    const positionalOrder=toNum(row[indexes.order])
    if (!blank(row[indexes.order]) && (!Number.isSafeInteger(positionalOrder) || positionalOrder<0)) errors.push('Row '+line+' has an invalid session order.')
    let resultNotes: Session['resultNotes']
    if(!blank(row[indexes.resultNotes])) {
      try {
        const parsed=JSON.parse(getText(row[indexes.resultNotes]))
        if(!isObject(parsed) || Object.entries(parsed).some(([name,note])=>typeof note!=='string' || !players.some(p=>p.name===name && Object.hasOwn(results,p.id)))) throw Error()
        resultNotes=Object.fromEntries(players.filter(p=>Object.hasOwn(parsed,p.name)).map(p=>[p.id,parsed[p.name] as string]))
      } catch { errors.push('Row '+line+' has invalid player result notes.') }
    }
    sessions.push({id,date,order:Number.isSafeInteger(positionalOrder) && positionalOrder>=0?positionalOrder:line,notes:getText(row[indexes.notes]),results,...(resultNotes?{resultNotes}:{}),...(Object.keys(source).length?{source}:{})})
  })
  const repeated=[...dates.values()].filter(n=>n>1).length
  if(repeated) warnings.push(repeated+' dates contain multiple sessions. Every row is preserved.')
  const unbalanced=sessions.filter(s=>!accounting(s.results,current.settings.tolerance).balanced)
  if(unbalanced.length) warnings.push(unbalanced.length+' sessions exceed the accounting tolerance.')
  if(!sessions.length) errors.push('No session rows were found.')
  return {club:{version:1,players,sessions:orderSessions(sessions),settings:current.settings},errors,warnings}
}
export function mergeClub(current:Club, incoming:Club) {
  const people=new Map(current.players.map(p=>[playerKey(p.name),p]))
  const playerIds=new Set(current.players.map(p=>p.id))
  const remap=new Map<string,string>()
  for (const p of incoming.players) {
    const key=playerKey(p.name)
    const previous=people.get(key)
    const id=previous?.id ?? (playerIds.has(p.id)?transferId(key,playerIds.size):p.id)
    remap.set(p.id,id)
    if(!previous) {
      const color=colors[people.size%colors.length]
      people.set(key,{...p,id,color:p.color||color})
      playerIds.add(id)
    }
  }
  const ids=new Map(current.sessions.map(s=>[s.id,s]))
  const signature=(s:Session)=>JSON.stringify([s.date,Object.entries(s.results).sort(([a],[b])=>a.localeCompare(b))])
  const remaining=new Map<string,number>()
  const matched=new Set<string>()
  for(const s of current.sessions) {
    const key=signature(s)
    remaining.set(key,(remaining.get(key)??0)+1)
  }
  let duplicates=0
  const conflicts:string[]=[]
  const mapped=incoming.sessions.map(session=>({...session,results:Object.fromEntries(Object.entries(session.results).map(([p,v])=>[remap.get(p)!,v])),
    ...(session.resultNotes?{resultNotes:Object.fromEntries(Object.entries(session.resultNotes).map(([p,v])=>[remap.get(p)!,v]))}:{})}))
  for (const next of mapped) {
    const old=ids.get(next.id)
    if(!old) continue
    if(signature(old)!==signature(next)) {conflicts.push(next.date+' ('+next.id+')');continue}
    duplicates++
    matched.add(next.id)
    const key=signature(next)
    remaining.set(key,(remaining.get(key)??1)-1)
  }
  for (const next of mapped) {
    if(matched.has(next.id)||ids.has(next.id)) continue
    const key=signature(next), available=remaining.get(key)??0
    if(available>0) {duplicates++;remaining.set(key,available-1);continue}
    ids.set(next.id,next)
  }
  return {club:{...current,players:[...people.values()],sessions:orderSessions([...ids.values()])}, duplicates, conflicts}
}
export function sessionRows(club:Club) {
  return [
    ['Date',...club.players.map(p=>p.name),'Session ID','Session order','Notes','Tổng ngày','Double check','Pot','__source row','__result notes'],
    ...orderSessions(club.sessions).map(s=>[s.date,...club.players.map(p=>s.results[p.id]??null),s.id,s.order,s.notes,s.source?.net??null,s.source?.check??null,s.source?.pot??null,s.source?.row??null,
      s.resultNotes?JSON.stringify(Object.fromEntries(club.players.filter(p=>Object.hasOwn(s.resultNotes!,p.id)).map(p=>[p.name,s.resultNotes![p.id]]))):null]),
  ]
}
export function csv(rows:(string|number|null|undefined)[][]) {
  return rows.map(row=>row.map(value=>{
    if(value==null) return ''
    if(typeof value==='number') return String(value)
    return '"'+value.replaceAll('"','""')+'"'
  }).join(',')).join('\r\n')
}
export function excel(club:Club) {
  const workbook=XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook,XLSX.utils.aoa_to_sheet(sessionRows(club)), 'Daily Input')
  return XLSX.write(workbook,{type:'array',bookType:'xlsx'}) as ArrayBuffer
}

export function download(filename:string,data:BlobPart,mime:string) {
  const url=URL.createObjectURL(new Blob([data],{type:mime}))
  const anchor=document.createElement('a')
  anchor.href=url;anchor.download=filename;anchor.click()
  setTimeout(()=>URL.revokeObjectURL(url),1000)
}

