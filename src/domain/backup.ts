import { defaultSettings, isISO, playerKey, type Club } from './model'
export const validId=(s:string)=>/^[a-zA-Z0-9_-]{1,100}$/.test(s)
export function isObject(v:unknown):v is Record<string,unknown> {return typeof v==='object' && v!==null && !Array.isArray(v)}
function strings(v:unknown) {return isObject(v)&&Object.values(v).every(x=>typeof x==='string')}
export function readBackup(content:string): Club {
  const raw=JSON.parse(content)
  if(!isObject(raw)||raw.version!==1||!Array.isArray(raw.players)||!Array.isArray(raw.sessions)||!isObject(raw.settings)) throw Error('This file is not a version 1 River backup.')
  const ids=new Set<string>(), names=new Set<string>(), sessions=new Set<string>()
  for(const p of raw.players) {
    if(!isObject(p) || typeof p.id!=='string'|| !validId(p.id)||ids.has(p.id)||typeof p.name!=='string'||!p.name.trim()||names.has(playerKey(p.name)) ||
       typeof p.nickname!=='string'||typeof p.avatar!=='string'||typeof p.notes!=='string'||typeof p.color!=='string'||!/^#[a-f\d]{6}$/i.test(p.color)||!strings(p.observations)) throw Error('Invalid or duplicate player in backup.')
    ids.add(p.id); names.add(playerKey(p.name))
  }
  for(const s of raw.sessions) {
    if(!isObject(s)||typeof s.id!=='string'||!validId(s.id)||sessions.has(s.id)||typeof s.date!=='string'||!isISO(s.date)||
       !Number.isSafeInteger(s.order)||Number(s.order)<0||typeof s.notes!=='string'||!isObject(s.results)||Object.entries(s.results).some(([p,v])=>!ids.has(p)||typeof v!=='number'||!Number.isFinite(v))||
       (s.resultNotes!==undefined&&(!strings(s.resultNotes)||Object.keys(s.resultNotes as object).some(p=>!Object.hasOwn(s.results as object,p))))||
       (s.source!==undefined&&(!isObject(s.source)||Object.entries(s.source).some(([key,v])=>key==='check'?typeof v!=='string':!['pot','net','row'].includes(key)||typeof v!=='number'||!Number.isFinite(v))))) throw Error('Invalid or duplicate session in backup.')
    sessions.add(s.id)
  }
  const cfg={...defaultSettings,...raw.settings}
  if(typeof cfg.name!=='string'||!cfg.name.trim()||typeof cfg.logo!=='string'||typeof cfg.unit!=='string'||!['dark','light'].includes(cfg.theme)||typeof cfg.tolerance!=='number'||!Number.isFinite(cfg.tolerance)||cfg.tolerance<0||
    !isObject(cfg.range)||!['all','month','previous','quarter','half','year','custom'].includes(cfg.range.preset)||
    (cfg.range.from!==undefined&&(typeof cfg.range.from!=='string'||!isISO(cfg.range.from)))||(cfg.range.to!==undefined&&(typeof cfg.range.to!=='string'||!isISO(cfg.range.to)))||(cfg.range.from&&cfg.range.to&&cfg.range.from>cfg.range.to)) throw Error('Invalid settings in backup.')
  return {...raw,settings:cfg} as Club
}
export const backup=(club:Club)=>JSON.stringify(club,null,2)
