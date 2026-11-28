import { useEffect, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react'
import { Slot } from '@radix-ui/react-slot'
import * as Dialog from '@radix-ui/react-dialog'
import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'
import { CalendarDays, ChevronDown, CircleHelp, Database, Search, X } from 'lucide-react'
import { animate, useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useClub } from '../data/club'
import { imageSource, type DateRange, type Player } from '../domain/model'
import { number, tone } from '../domain/format'
import type { Insight } from '../domain/insights'

export const cn=(...classes:Parameters<typeof clsx>)=>twMerge(clsx(...classes))
export function Button({asChild,variant='',className,...props}:ButtonHTMLAttributes<HTMLButtonElement>&{asChild?:boolean;variant?:string}) {
  const Component=asChild?Slot:'button'
  return <Component className={cn('button',variant,className)} {...props}/>
}
export function Avatar({player,large=false}:{player:Pick<Player,'name'|'avatar'|'color'>;large?:boolean}) {
  const source=imageSource(player.avatar)
  const [failed,setFailed]=useState(false)
  useEffect(()=>setFailed(false),[source])
  return <span className={cn('avatar',large&&'avatar-large')} style={{'--player':player.color} as CSSProperties}>
    {source&&!failed?<img src={source} alt="" onError={()=>setFailed(true)}/>:player.name.split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join('').toLocaleUpperCase('vi')}
  </span>
}
export function Money({value,signed=true,color=true}:{value:number|null|undefined;signed?:boolean;color?:boolean}) {
  const {club}=useClub()
  return <span className={cn('numeric',color&&tone(value??null))}>{number(value,signed)}{value!=null&&Number.isFinite(value)&&club.settings.unit&&<span className="unit"> {club.settings.unit}</span>}</span>
}
export function Counter({value,format}:{value:number;format:(value:number)=>string}) {
  const reduced=useReducedMotion()
  const [shown,setShown]=useState(value)
  useEffect(()=>{
    if(reduced) {setShown(value);return}
    const control=animate(0,value,{duration:.45,ease:'easeOut',onUpdate:setShown})
    return ()=>control.stop()
  },[value,reduced])
  return <span className="numeric">{format(shown)}</span>
}
export function PageTitle({tag,title,description,actions}:{tag?:string;title:string;description?:string;actions?:ReactNode}) {
  return <header className="page-title"><div>{tag&&<p className="eyebrow">{tag}</p>}<h1>{title}</h1>{description&&<p className="muted">{description}</p>}</div>{actions}</header>
}
export function Panel({title,subtitle,action,children,className,style}:{title?:string;subtitle?:string;action?:ReactNode;children:ReactNode;className?:string;style?:CSSProperties}) {
  return <section className={cn('panel',className)} style={style}>{title&&<header className="panel-head"><div><h2>{title}</h2>{subtitle&&<p className="muted">{subtitle}</p>}</div>{action}</header>}{children}</section>
}
export function Empty({title='No records in this view',text='Try another date range or update your filters.',importLink=false}:{title?:string;text?:string;importLink?:boolean}) {
  return <div className="empty"><Database size={25}/><strong>{title}</strong><span>{text}</span>{importLink&&<Button asChild variant="primary"><Link to="/data">Import history</Link></Button>}</div>
}
export function SearchBox({value,onChange,label}:{value:string;onChange:(v:string)=>void;label:string}) {
  return <label className="searchbox"><Search size={17}/><input aria-label={label} placeholder={label} value={value} onChange={e=>onChange(e.target.value)}/></label>
}
const presets=[['all','All time'],['month','This month'],['previous','Last month'],['quarter','Last 3 months'],['half','Last 6 months'],['year','This year'],['custom','Custom range']] as const
export function RangeControls({value,onChange,compact=false}:{value:DateRange;onChange:(v:DateRange)=>void;compact?:boolean}) {
  return <div className={cn('range-controls',compact&&'range-compact')}>
    <label className="range-select"><CalendarDays size={16}/><select aria-label="Date range" value={value.preset} onChange={e=>onChange({...value,preset:e.target.value as DateRange['preset']})}>{presets.map(([id,name])=><option key={id} value={id}>{name}</option>)}</select><ChevronDown size={14}/></label>
    {value.preset==='custom'&&<div className="date-inputs"><input aria-label="Start date" type="date" value={value.from??''} max={value.to} onChange={e=>onChange({...value,from:e.target.value||undefined})}/><span>–</span><input aria-label="End date" type="date" value={value.to??''} min={value.from} onChange={e=>onChange({...value,to:e.target.value||undefined})}/></div>}
  </div>
}
export function DateFilter(){const {range,setRange}=useClub();return <RangeControls value={range} onChange={setRange} compact/>}
export function FormDots({values}:{values:number[]}) {
  return <span className="form-dots" title={values.length?'Oldest to newest: '+values.map(v=>v>0?'Win':v<0?'Loss':'Break-even').join(', '):'No results'}>
    {values.length?values.map((v,i)=><span className={v>0?'win':v<0?'loss':'even'} key={i}/>):'—'}
  </span>
}
export function Notice({text,error=false}:{text:string;error?:boolean}) {return text?<p className={cn('notice',error&&'notice-error')} role={error?'alert':'status'}>{text}</p>:null}
export function Modal({title,description,open,onOpenChange,children}:{title:string;description:string;open:boolean;onOpenChange:(v:boolean)=>void;children:ReactNode}) {
  return <Dialog.Root open={open} onOpenChange={onOpenChange}><Dialog.Portal><Dialog.Overlay className="modal-overlay"/><Dialog.Content className="panel modal-content">
    <div className="toolbar"><Dialog.Title>{title}</Dialog.Title><Dialog.Close asChild><button aria-label="Close dialog" className="icon-button"><X size={18}/></button></Dialog.Close></div>
    <Dialog.Description className="muted">{description}</Dialog.Description>{children}
  </Dialog.Content></Dialog.Portal></Dialog.Root>
}
export function Help({text}:{text:string}) {return <span className="help" tabIndex={0} aria-label={text}><CircleHelp size={14}/><span role="tooltip">{text}</span></span>}
export function Insights({items}:{items:Insight[]}) {
  return items.length?<div className="insight-list">{items.map((item,i)=><details key={item.category} open={i===0?true:undefined}><summary><span><span className="eyebrow">{item.category}</span><strong>{item.title}</strong></span><ChevronDown size={17}/></summary><p>{item.evidence}</p></details>)}</div>:<Empty/>
}

