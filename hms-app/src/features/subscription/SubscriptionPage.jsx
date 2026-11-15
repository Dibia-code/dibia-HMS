import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo, useSyncEngine } from '@/data/RepositoryContext'
import { usePageHeader, Card, CardHead, Pill, Switch, useToast } from '@/components'
import { naira } from '@/lib/format'
import { apiBase } from '@/lib/apiBase'
import { hmsBackendAuthEnabled } from '@/lib/runtimeMode'
import { DEMO_MODULES, DEMO_MODULE_CODES } from '@/data/modules'

export default function SubscriptionPage() {
  const { user, can, updateSession } = useAuth()
  const repo = useRepo()
  const sync = useSyncEngine()
  const toast = useToast()
  const [modules, setModules] = useState([])
  const [error, setError] = useState('')
  const [demoCodes, setDemoCodes] = useState(() => user?.moduleCodes || DEMO_MODULE_CODES)
  const demoAdmin = user?.hospitalId === 'hosp_demo' && !hmsBackendAuthEnabled() && can(PERM.SETTINGS_MANAGE)
  usePageHeader({ title: 'Modules and billing', subtitle: 'Module access is activated by Dibia after manual payment confirmation.' }, [])

  const demoRows = useMemo(() => DEMO_MODULES.map((module) => ({
    ...module,
    entitlementStatus: 'entitled',
    activationStatus: demoCodes.includes(module.code) ? 'enabled' : 'disabled',
    priceMinor: 0,
  })), [demoCodes])

  useEffect(() => {
    const baseUrl = apiBase()
    const token = sync.remote?.accessToken
    if (!token) return
    let cancelled = false
    fetch(`${baseUrl}/tenant/modules`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => {
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.message || 'Could not load module access')
        if (!cancelled) setModules(result.modules || [])
      })
      .catch((cause) => { if (!cancelled) setError(cause.message) })
    return () => { cancelled = true }
  }, [sync, user?.hospitalId])

  async function toggleDemoModule(code, enabled) {
    const next = enabled ? [...new Set([...demoCodes, code])] : demoCodes.filter((value) => value !== code)
    setDemoCodes(next)
    try {
      await repo.update('hospitals', user.hospitalId, { moduleCodes: next })
      updateSession({ moduleCodes: next })
      toast.success(`${DEMO_MODULES.find((module) => module.code === code)?.name || 'Module'} ${enabled ? 'enabled' : 'disabled'}`)
    } catch (cause) {
      setDemoCodes(demoCodes)
      toast.error(cause.message || 'Could not update demo module access')
    }
  }

  const rows = demoAdmin ? demoRows : modules

  return (
    <Card>
      <CardHead title="Hospital modules" />
      <p className="text-muted">{demoAdmin ? 'Demo Hospital has synthetic module access. Toggle modules to preview the exact workspace navigation and route locks your staff will receive.' : 'All modules start locked. Contact the Dibia team for module pricing and manual payment details. After confirming your payment, an administrator enables the modules you paid for. Special Pro access can also be granted by an administrator.'}</p>
      {error && <p role="alert" className="text-muted">{error}</p>}
      {rows.length > 0 ? rows.map((module) => {
        const enabled = module.entitlementStatus === 'entitled' && module.activationStatus === 'enabled'
        return <div key={module.code} className="row-between" style={{ padding: '14px 0', borderBottom: '1px solid var(--hairline)' }}>
          <div><strong>{module.name}</strong><div className="text-muted">{module.description}</div>{Number(module.priceMinor) > 0 && <div className="text-muted">{naira(module.priceMinor / 100)} per month</div>}</div>
          {demoAdmin ? <Switch checked={enabled} onChange={(value) => toggleDemoModule(module.code, value)} label={enabled ? 'Enabled' : 'Locked'} /> : <Pill tone={enabled ? 'active' : 'pending'}>{enabled ? 'Enabled' : 'Locked'}</Pill>}
        </div>
      }) : !error && <p className="text-muted">Module access details are available after connecting to the hospital service.</p>}
      <p className="text-muted mt-2">{demoAdmin ? 'This editor changes only the local synthetic Demo Hospital tenant.' : 'A manual payment confirmation does not automatically unlock every module. Each paid module is enabled separately by Dibia administration.'}</p>
    </Card>
  )
}
