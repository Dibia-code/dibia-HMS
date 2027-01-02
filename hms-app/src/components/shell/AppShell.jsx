import {directReferral} from './duties'
import {useAuth} from '@/auth/AuthContext'
import {IntakeDrafts} from './IntakeDrafts'
import { Outlet, Link, useParams, useLocation, useNavigate, useNavigationType } from 'react-router-dom'
import { useState, useEffect } from 'react'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { SyncBanner } from './SyncBanner'
import { BottomNav } from './BottomNav'
import { PageHeaderProvider, useHeaderState } from './pageHeaderContext'
import LegalFooter from '@/components/LegalFooter'

function PageHead() {
  const { header } = useHeaderState()
  if (!header.title) return null
  return (
    <div className="page-head">
      <div>
        <h1 className="page-title">{header.title}</h1>
        {header.subtitle && <div className="page-sub">{header.subtitle}</div>}
      </div>
      {header.actions && <div className="page-actions">{header.actions}</div>}
    </div>
  )
}

function WorkspaceBack({ slug }) {
  const { key, pathname } = useLocation()
  const action = useNavigationType()
  const navigate = useNavigate()
  const [trail, setTrail] = useState([key])
  useEffect(() => {
    setTrail(old => {
      if (old.at(-1) === key) return old
      if (action === 'POP') return old.includes(key) ? old.slice(0, old.indexOf(key) + 1) : [key]
      return [...(action === 'REPLACE' ? old.slice(0, -1) : old), key].slice(-80)
    })
  }, [key, action])
  const home = '/' + slug + '/dashboard'
  if (trail.length < 2) return pathname === home ? null : <Link to={home}>← Dashboard</Link>
  return <button type="button" style={{padding:'8px 12px', cursor:'pointer'}} onClick={() => navigate(-1)}>← Back</button>
}

export function AppShell() {
  const {user}=useAuth()
  const { hospitalSlug } = useParams()
  const [navOpen, setNavOpen] = useState(false)
  return (
    <PageHeaderProvider>
      <div className="app-shell">
        <Sidebar open={navOpen} onNavigate={() => setNavOpen(false)} onClose={() => setNavOpen(false)} />
        <div className="main">
          <Topbar onMenu={() => setNavOpen((open) => !open)} menuOpen={navOpen} />
          <SyncBanner />
          <nav aria-label="Workspace" className="workspace-tools" >
            <WorkspaceBack key={hospitalSlug} slug={hospitalSlug} />
          {directReferral(user) && <Link to={`/${hospitalSlug}/referrals`}>Referrals</Link>}
          <Link className="department-link" to={`/${hospitalSlug}/departments`}>More tasks</Link>
          </nav>
          <main className="content">
            <PageHead />
            <IntakeDrafts><Outlet /></IntakeDrafts>
          </main>
          <LegalFooter className="shell-legal-footer" />
        </div>
      </div>
      <BottomNav />
    </PageHeaderProvider>
  )
}
