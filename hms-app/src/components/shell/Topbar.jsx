import {useLocation} from 'react-router-dom'
import {stationLabel} from './duties'
import {StaffStation} from '@/features/stations/Stations'
import {Resume} from '@/features/stations/Resume'
import { useAuth } from '@/auth/AuthContext'
import { roleLabel } from '@/auth/roles'
import { SyncChip } from './SyncChip'
import { ProfileMenu } from './ProfileMenu'
import { useModule } from './useModule'
import { Button } from '../ui/Button'
import { hmsDemoModeEnabled } from '@/lib/runtimeMode'
import DemoGuide from '@/features/demo/DemoGuide'
import DemoRoleSwitcher from '@/features/demo/DemoRoleSwitcher'

export function Topbar({ onMenu, menuOpen }) {
  const { user, switchStaff } = useAuth()
  const mod = useModule()
  const roles = user?.roles || []
  const segment=useLocation().pathname.split('/')[2]
  const station=stationLabel(segment,roles,mod.label)
  const roleText = roles.length ? `${roleLabel(roles[0])}${roles.length > 1 ? ` +${roles.length - 1}` : ''}` : 'Staff'

  return (
    <>
    <header className="module-bar" style={{ '--module-accent': mod.accent }}>
      <Button className="mobile-menu-toggle" variant="quiet" icon={menuOpen ? 'close' : 'menu'} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={onMenu} />
      <div className="mb-module">{segment==='dashboard'?'Dashboard':segment==='departments'?'More tasks':mod.label}</div>
      {user?.hospitalName && <div className="mb-hospital">{user.hospitalName}</div>}
      <div className="mb-right">
        <SyncChip />
        <div className="mb-who">
          <div className="n">{user?.name}</div>
          <div className="r">{roleText}</div>
        </div>
        <button type="button" className="staff-handover" onClick={switchStaff}>Switch staff</button>
        <ProfileMenu />
      </div>
    </header>
    {hmsDemoModeEnabled() && <div className="preview-toolbar">
      <details className="preview-controls"><summary>Demo options</summary>
        <DemoRoleSwitcher />
        <DemoGuide triggerLabel="Guide"/>
      </details>
      <StaffStation key={user.userId+station} label={station}/>
      {roles.includes('doctor') && <Resume user={user}/>}
    </div>}
    </>
  )
}
