import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { landingPath, permissionsFor } from '@/auth/permissions'
import { useAuth } from '@/auth/AuthContext'
import { useToast } from '@/components'
import { DEMO_ROLES, rememberDemoRole } from './demoData'

// Demo only: switch to another sample role from any screen, without going back to /demo.
export default function DemoRoleSwitcher() {
  const { user, loginDemoAccount } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  if (user?.hospitalId !== 'hosp_demo') return null
  const current = DEMO_ROLES.some((role) => role.id === user.userId) ? user.userId : ''

  async function switchTo(roleId) {
    if (!roleId || roleId === user.userId) return
    setBusy(true)
    try {
      const session = await loginDemoAccount(roleId)
      const role = DEMO_ROLES.find((item) => item.id === roleId)
      rememberDemoRole(roleId)
      navigate(`/${session.hospitalSlug}/${role?.route || landingPath(permissionsFor(session.roles))}`, { replace: true })
      toast.success(`Now viewing as ${role?.label || session.name}`)
    } catch (error) {
      toast.error(error.message || 'Could not switch demo role')
    } finally {
      setBusy(false)
    }
  }

  return (
    <label className="demo-role-switcher">
      <span>View as</span>
      <select aria-label="Switch demo role" value={current} disabled={busy} onChange={(event) => switchTo(event.target.value)}>
        {!current && <option value="">Choose a role</option>}
        {DEMO_ROLES.map((role) => <option key={role.id} value={role.id}>{role.label}</option>)}
      </select><b className="demo-arrow" aria-hidden="true">▾</b>
    </label>
  )
}
