import {duties} from './duties'
import {useState} from 'react'
import { NavLink } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useHospital } from '@/hooks/useHospital'
import { roleLabel } from '@/auth/roles'
import { Icon } from '../Icon'
import { MODULES, visibleNav } from './nav'
import { cx } from '@/lib/cx'
import { hmsBackendAuthEnabled } from '@/lib/runtimeMode'

export function Sidebar({ onNavigate, open = false, onClose }) {
  const { user, can, logout } = useAuth()
  const { config } = useHospital()
  const backendEnabled = hmsBackendAuthEnabled()
  const slug = user?.hospitalSlug
  const [search,setSearch] = useState('')
  const available = visibleNav(can, user?.moduleCodes, backendEnabled, config.pharmacyCollectPayments, user?.roles || [], user?.hospitalId)
  const {primary}=duties(available,user?.roles)
  const term = search.trim().toLowerCase()
  const sections = available.map(section=>({...section,items:section.items.filter(item=>
    term ? [item.label,section.label,item.to].join(' ').toLowerCase().includes(term) : primary.includes(item))})).filter(section=>section.items.length)
  const roles = (user?.roles || []).map(roleLabel).join(', ')

  return (
    <>
    {open && <button className="sidebar-scrim" type="button" aria-label="Close navigation" onClick={onClose} />}
    <aside className={`sidebar${open ? ' mobile-open' : ''}`}>
      <div className="sb-logo">
        <span className="mark">
          <Icon name="activity" />
        </span>
        <span className="name">Dibia</span>
      </div>

      <div className="sb-org">
        <div className="org-name">{user?.hospitalName || 'Hospital'}</div>
        <div className="org-plan">{roles || 'Staff'}</div>
      </div>

      <label className="workspace-search"><Icon name="search" />
        <input type="search" placeholder="Find a task" aria-label="Find a task" value={search}
          onChange={event=>setSearch(event.target.value)} onKeyDown={event=>{if(event.key==='Escape')setSearch('')}} />
      </label>
      {!sections.length && <p className="text-muted">No matching task</p>}
      <nav aria-label="Main">
        {sections.map((section) => (
          <div key={`${section.module}-${section.label}`} style={{ '--module-accent': MODULES[section.module].accent }}>
            {section.label && <div className="sb-section">{section.label}</div>}
            {section.items.map((item) => (
              <NavLink
                key={item.to}
                to={`/${slug}/${item.to}`}
                className={({ isActive }) => cx('sb-link', isActive && 'active')}
                onClick={()=>{setSearch('');onNavigate?.()}}
                title={item.label}
              >
                <Icon name={item.icon} />
                <span>{item.label}</span>
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sb-bottom">
        <button type="button" className="sb-link" onClick={logout} title="Sign out">
          <Icon name="logout" />
          <span>Sign out</span>
        </button>
      </div>
    </aside>
    </>
  )
}
