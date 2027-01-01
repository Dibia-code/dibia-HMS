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
  const roleText = roles.length ? `${roleLabel(roles[0])}${roles.length > 1 ? ` +${roles.length - 1}` : ''}` : 'Staff'

  return (
    <header className="module-bar" style={{ '--module-accent': mod.accent }}>
      <Button className="mobile-menu-toggle" variant="quiet" icon={menuOpen ? 'close' : 'menu'} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} onClick={onMenu} />
      <div className="mb-module">{mod.label}</div>
      {user?.hospitalName && <div className="mb-hospital">{user.hospitalName}</div>}
      <div className="mb-right">
        {hmsDemoModeEnabled() && <StaffStation key={mod.label} label={mod.label}/>}
        {hmsDemoModeEnabled() && roles.includes('doctor') && <Resume user={user}/>}
        {hmsDemoModeEnabled() && <DemoRoleSwitcher />}
        {hmsDemoModeEnabled() && <span className="mb-guide"><DemoGuide triggerLabel={<><span className="lbl-full">Demo guide</span><span className="lbl-short">Guide</span></>} /></span>}
        <SyncChip />
        <div className="mb-who">
          <div className="n">{user?.name}</div>
          <div className="r">{roleText}</div>
        </div>
        <button type="button" className="staff-handover" onClick={switchStaff}>Switch staff</button>
        <ProfileMenu />
      </div>
    </header>
  )
}
