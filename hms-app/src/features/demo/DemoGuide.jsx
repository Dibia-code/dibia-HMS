import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { landingPath, permissionsFor } from '@/auth/permissions'
import { useAuth } from '@/auth/AuthContext'
import { Button, Modal, useToast } from '@/components'
import { DEMO_ROLES, DEMO_TOUR, rememberDemoRole } from './demoData'

export default function DemoGuide({ triggerLabel = 'All roles and walkthrough', autoOpen = false }) {
  const [open, setOpen] = useState(autoOpen)
  const [busy, setBusy] = useState(false)
  const { loginDemoAccount } = useAuth()
  const navigate = useNavigate()
  const toast = useToast()

  async function enterRole(roleId, route) {
    setBusy(true)
    try {
      const session = await loginDemoAccount(roleId)
      rememberDemoRole(roleId)
      const role = DEMO_ROLES.find((item) => item.id === roleId)
      navigate(`/${session.hospitalSlug}/${route || role?.route || landingPath(permissionsFor(session.roles))}`, { replace: true })
      setOpen(false)
    } catch (error) {
      toast.error(error.message || 'Could not open this demo role')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      {triggerLabel && <Button variant="quiet" disabled={busy} onClick={() => setOpen(true)}>{triggerLabel}</Button>}
      {open && <Modal title="Explore Dibia HMS" wide onClose={() => setOpen(false)} actions={<Button variant="quiet" onClick={() => setOpen(false)}>Close</Button>}>
        <p className="text-muted">Follow the sample hospital journey across roles. Use fictional information only. Changes remain in this browser and are not shared with other testers.</p>
        <div className="demo-tour-list">
          {DEMO_TOUR.map((task, index) => {
            const role = DEMO_ROLES.find((item) => item.id === task.role)
            return <article className="demo-tour-item" key={task.title}>
              <span className="demo-tour-step">{String(index + 1).padStart(2, '0')}</span>
              <div className="grow">
                <h3>{task.title}</h3>
                <p>{task.detail}</p>
                <span className="text-muted">Role: {role.label}</span>
              </div>
              <Button size="sm" variant="quiet" disabled={busy} onClick={() => enterRole(task.role, task.route)}>{task.action}</Button>
            </article>
          })}
        </div>
        <section className="demo-account-list" aria-labelledby="demo-account-title">
          <h3 id="demo-account-title">Demo roles</h3>
          <p className="text-muted">Choose a role to open its workspace. Guest access uses sample records in this browser.</p>
          {DEMO_ROLES.map((role) => <div className="demo-account-row" key={role.id}>
            <div><strong>{role.label}</strong><span>{role.email}</span><small>{role.note}</small></div>
            <Button size="sm" variant="quiet" disabled={busy} onClick={() => enterRole(role.id)}>{role.label === 'Hospital Admin' ? 'Start here' : 'Use this role'}</Button>
          </div>)}
        </section>
      </Modal>}
    </>
  )
}
