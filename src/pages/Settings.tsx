import { useState } from 'react'
import { ImagePlus, Save } from 'lucide-react'
import { useClub } from '../data/club'
import { createPlayer, imageSource, playerKey, type Player } from '../domain/model'
import { Avatar, Button, Modal, Notice, PageTitle, Panel, RangeControls } from '../ui/components'

export const observationFields=['General playing style','Tight or loose tendencies','Aggressive or passive tendencies','Preflop observations','Postflop observations','Bluffing tendencies','Notable hands','Personal strengths','Areas for improvement','General notes']

function ImageField({label,value,onChange}:{label:string;value:string;onChange:(v:string)=>void}) {
  const [error,setError]=useState('')
  return <div className="image-field"><label>{label}<input type="text" value={value.startsWith('data:')?'':value} placeholder={value.startsWith('data:')?'Image uploaded':'https://…'} onChange={e=>{onChange(e.target.value);setError('')}}/></label>
    <div className="toolbar"><label className="file-button button"><ImagePlus size={15}/> Upload image<input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={e=>{
      const file=e.target.files?.[0]
      if(!file) return
      if(!/^image\/(png|jpeg|webp|gif)$/.test(file.type)||file.size>350000) {setError('Choose a PNG, JPG, WebP or GIF up to 350 KB.');return}
      const reader=new FileReader()
      reader.onload=()=>{onChange(String(reader.result));setError('')}
      reader.onerror=()=>setError('The image could not be read.')
      reader.readAsDataURL(file)
    }}/></label>{value&&<Button type="button" onClick={()=>onChange('')}>Remove image</Button>}</div><Notice text={error} error/></div>
}
export function PlayerEditor({player,onClose,onSaved}:{player?:Player;onClose:()=>void;onSaved?:(id:string)=>void}) {
  const {club,save,busy}=useClub()
  const [draft,setDraft]=useState(()=>player??createPlayer('',club.players.length))
  const [error,setError]=useState('')
  return <Modal title={player?'Edit player profile':'Add a player'} description="Set the player’s name, avatar, nickname and profile colour." open onOpenChange={o=>{if(!o)onClose()}}>
    <form onSubmit={async e=>{
      e.preventDefault()
      const name=draft.name.trim().normalize('NFC')
      if(!name||club.players.some(p=>p.id!==draft.id&&playerKey(p.name)===playerKey(name))) {setError('Enter a unique player name.');return}
      if(draft.avatar&&!imageSource(draft.avatar)) {setError('Enter an HTTPS image URL or upload an image.');return}
      const next={...draft,name,nickname:draft.nickname.trim()}
      try {await save({...club,players:player?club.players.map(p=>p.id===player.id?next:p):[...club.players,next]});onClose();onSaved?.(next.id)} catch(e){setError((e as Error).message)}
    }}><div className="toolbar"><Avatar player={{...draft,name:draft.name||'?'}} large/><label>Accent colour<input aria-label="Accent colour" type="color" value={draft.color} onChange={e=>setDraft({...draft,color:e.target.value})}/></label></div>
      <div className="form-grid"><label>Player name<input required maxLength={100} value={draft.name} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Nickname<input maxLength={100} value={draft.nickname} onChange={e=>setDraft({...draft,nickname:e.target.value})}/></label></div>
      <ImageField label="Avatar URL" value={draft.avatar} onChange={avatar=>setDraft({...draft,avatar})}/>
      <label>Profile notes<textarea value={draft.notes} rows={2} onChange={e=>setDraft({...draft,notes:e.target.value})}/></label><Notice text={error} error/><div className="modal-actions"><Button type="button" onClick={onClose}>Cancel</Button><Button variant="primary" disabled={busy}>{busy?'Saving…':'Save player'}</Button></div>
    </form></Modal>
}
export default function Settings() {
  const {club,cloud,canEdit,save,busy,setRange}=useClub()
  const [draft,setDraft]=useState(club.settings)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  return <><PageTitle tag="PREFERENCES" title="Settings" description="Configure the club identity, display and accounting tolerance."/>
    <div className="split-grid">
      <Panel title="Club preferences" subtitle={canEdit?'Shared defaults for the club.':'Read-only club defaults.'}>
        {canEdit?<form onSubmit={async e=>{
          e.preventDefault();setError('');setNotice('')
          if(!draft.name.trim()) {setError('Enter a club name.');return}
          if(draft.logo&&!imageSource(draft.logo)) {setError('Enter an HTTPS logo URL or upload an image.');return}
          try {await save({...club,settings:{...draft,name:draft.name.trim(),unit:draft.unit.trim()}});setRange(draft.range);setNotice('Preferences saved.')} catch(e){setError((e as Error).message)}
        }}><fieldset disabled={busy}>
          <div className="form-grid"><label>Club name<input value={draft.name} required maxLength={70} onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Display unit<input value={draft.unit} placeholder="e.g. chips, AUD" maxLength={12} onChange={e=>setDraft({...draft,unit:e.target.value})}/></label></div>
          <ImageField label="Club logo URL" value={draft.logo} onChange={logo=>setDraft({...draft,logo})}/>
          <div className="form-grid"><label>Theme<select value={draft.theme} onChange={e=>setDraft({...draft,theme:e.target.value as typeof draft.theme})}><option value="dark">Dark</option><option value="light">Light</option></select></label><label>Accounting tolerance<input type="number" min="0" required step="any" value={draft.tolerance} onChange={e=>setDraft({...draft,tolerance:e.target.valueAsNumber})}/></label></div>
          <p className="muted small">The display unit applies to recorded amounts. A session is balanced when the absolute difference is within the tolerance.</p>
          <div><span className="field-label">Default date range</span><RangeControls value={draft.range} onChange={range=>setDraft({...draft,range})}/></div>
          <Button variant="primary"><Save size={16}/> Save preferences</Button>
        </fieldset></form>:<dl className="readout"><dt>Club name</dt><dd>{club.settings.name}</dd><dt>Display unit</dt><dd>{club.settings.unit||'—'}</dd><dt>Theme</dt><dd>{club.settings.theme}</dd><dt>Accounting tolerance</dt><dd>{club.settings.tolerance}</dd></dl>}<Notice text={notice}/><Notice text={error} error/>
      </Panel>
      <Panel title="Workspace" subtitle={cloud?'Shared Supabase ledger':'This browser'}>
        <p className="muted">{cloud?(canEdit?'Administrator access.':'Guest access. Club preferences are read-only.'):(canEdit?'Changes are saved in local browser storage. Use a JSON backup to transfer your club to another browser.':'Guest access. Club preferences are read-only.')}</p>
      </Panel>
    </div>
  </>
}

