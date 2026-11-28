import { lazy, StrictMode, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeftRight, CalendarDays, Database, LayoutDashboard, Menu, PanelLeftClose, PanelLeftOpen, Plus, Settings as SettingsIcon, Spade, Users, X } from 'lucide-react'
import { MotionConfig } from 'motion/react'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import '@fontsource/inter/latin-700.css'
import '@fontsource/inter/vietnamese-400.css'
import '@fontsource/inter/vietnamese-600.css'
import '@fontsource/space-grotesk/latin-500.css'
import '@fontsource/space-grotesk/latin-600.css'
import '@fontsource/space-grotesk/latin-700.css'
import '@fontsource/space-grotesk/vietnamese-600.css'
import '@fontsource/space-grotesk/vietnamese-700.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import '@fontsource/jetbrains-mono/latin-600.css'
import { ClubProvider, useClub } from './data/club'
import { imageSource } from './domain/model'
import { Button, DateFilter, Empty, PageTitle } from './ui/components'
import AdminAccess from './ui/AdminAccess'
import Summary from './pages/Summary'
import Players from './pages/Players'

import Compare from './pages/Compare'
import Sessions, { SessionDetail } from './pages/Sessions'

import Settings from './pages/Settings'
import './style.css'

const Profile=lazy(()=>import('./pages/Profile'))
const Data=lazy(()=>import('./pages/Data'))

const navigation=[
  {to:'/',name:'Club summary',icon:LayoutDashboard},{to:'/players',name:'Players',icon:Users},
  {to:'/compare',name:'Compare',icon:ArrowLeftRight},{to:'/sessions',name:'Sessions',icon:CalendarDays},
  {to:'/data',name:'Data management',icon:Database},{to:'/settings',name:'Settings',icon:SettingsIcon},
]
function App() {
  const location=useLocation()
  const navigate=useNavigate()
  const {club,canEdit,cloud}=useClub()
  const [collapsed,setCollapsed]=useState(()=>localStorage.getItem('river-sidebar')==='collapsed')
  const [mobile,setMobile]=useState(false)
  useEffect(()=>{setMobile(false);window.scrollTo(0,0)},[location.pathname])
  useEffect(()=>{if(!mobile)return;const close=(e:KeyboardEvent)=>{if(e.key==='Escape')setMobile(false)};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[mobile])
  const section=navigation.find(n=>n.to==='/'?location.pathname==='/':location.pathname.startsWith(n.to))
  const filter=!['/settings','/data'].includes(location.pathname)
  const customLogo=imageSource(club.settings.logo)
  const accessLabel=cloud?(canEdit?'Administrator':'Guest'):'Browser workspace'
  return <div className={'app-shell '+(collapsed?'is-collapsed':'')}>
    <a className="skip-link" href="#main-content">Skip to content</a>
    {mobile&&<button className="mobile-overlay" aria-label="Close menu" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar '+(mobile?'mobile-open':'')}>
      <Link className="brand" to="/" aria-label={club.settings.name+' home'}><img src={customLogo??'/river.svg'} onError={e=>{if(!e.currentTarget.src.endsWith('/river.svg'))e.currentTarget.src='/river.svg'}} width="43" height="43" alt=""/><span><strong>{club.settings.name}</strong><small>POKER CLUB</small></span></Link>
      <nav className="side-navigation" aria-label="Main navigation"><p>ANALYTICS</p>{navigation.slice(0,4).map(({icon:Icon,...n})=><NavLink key={n.to} end={n.to==='/'} to={n.to} aria-label={n.name} title={n.name}><Icon size={18}/><span>{n.name}</span></NavLink>)}
      <p>WORKSPACE</p>{navigation.slice(4).map(({icon:Icon,...n})=><NavLink key={n.to} to={n.to} aria-label={n.name} title={n.name}><Icon size={18}/><span>{n.name}</span></NavLink>)}</nav>
      <div className="sidebar-footer"><span className="side-club-card" title={accessLabel}><span className="icon-tile"><Spade size={15}/></span><span><strong>{cloud?accessLabel:'Local club'}</strong>{!cloud&&<small>{accessLabel}</small>}</span></span>
      <AdminAccess/>
      <button className="side-toggle" aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} onClick={()=>{localStorage.setItem('river-sidebar',collapsed?'expanded':'collapsed');setCollapsed(!collapsed)}}>{collapsed?<PanelLeftOpen size={18}/>:<PanelLeftClose size={18}/>}<span>Collapse sidebar</span></button></div>
    </aside>
    <div className="workspace"><header className="topbar"><div className="topbar-title"><button className="icon-button mobile-toggle" aria-label={mobile?'Close menu':'Open menu'} aria-expanded={mobile} onClick={()=>setMobile(!mobile)}>{mobile?<X size={21}/>:<Menu size={21}/>}</button><span className={location.pathname==='/'?'summary-topbar-label':''}>{section?.name??'Club workspace'}</span></div><div className="topbar-actions">{filter&&<DateFilter/>}{canEdit&&location.pathname==='/'&&<Button variant="primary" onClick={()=>navigate('/sessions',{state:{create:true}})}><Plus size={17}/> <span>New session</span></Button>}</div></header>
      <main id="main-content" className="content" key={location.pathname+(canEdit?'#editor':'#guest')}><Suspense fallback={<div className="panel" role="status"><p>Loading page…</p><div className="skeleton"/></div>}><Routes>
        <Route path="/" element={<Summary/>}/><Route path="/players" element={<Players/>}/><Route path="/players/:playerId" element={<Profile/>}/><Route path="/compare" element={<Compare/>}/><Route path="/sessions" element={<Sessions/>}/><Route path="/sessions/:sessionId" element={<SessionDetail/>}/><Route path="/data" element={<Data/>}/><Route path="/settings" element={<Settings/>}/><Route path="*" element={<><PageTitle title="Page unavailable"/><Empty title="Page not found" text="Use the club navigation to continue."/><Button asChild><Link to="/">Club summary</Link></Button></>}/>
      </Routes></Suspense></main>
    </div>
  </div>
}
createRoot(document.getElementById('root')!).render(<StrictMode><MotionConfig reducedMotion="user"><BrowserRouter><ClubProvider><App/></ClubProvider></BrowserRouter></MotionConfig></StrictMode>)

