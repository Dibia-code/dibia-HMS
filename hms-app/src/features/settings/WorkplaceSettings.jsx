import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo, useSyncEngine } from '@/data/RepositoryContext'
import { useHospital } from '@/hooks/useHospital'
import { useToast, Card, CardHead, Button, Field, Input } from '@/components'

export default function WorkplaceSettings() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const sync = useSyncEngine()
  const toast = useToast()
  const { hospital, config } = useHospital()
  const canManage = can(PERM.SETTINGS_MANAGE)
  const [teamLink, setTeamLink] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setTeamLink(config.doctorTeamLink || '')
  }, [hospital?.id, config.doctorTeamLink])

  async function save() {
    const value = teamLink.trim()
    if (value) {
      try {
        const url = new URL(value)
        if (url.protocol !== 'https:') throw new Error()
      } catch {
        toast.error('Enter a valid secure HTTPS group or chat link')
        return
      }
    }
    setBusy(true)
    try {
      if (sync.remote?.configured) {
        const response = await sync.remote.request(`${sync.remote.baseUrl}/settings/hospital`, {
          method: 'PATCH', credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ doctorTeamLink: value || null }),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.message || 'Could not save the doctor team link')
        window.dispatchEvent(new CustomEvent('dibia:hospital-settings-updated', { detail: result.settings || {} }))
      } else {
        await repo.update('hospitals', user.hospitalId, { doctorTeamLink: value || null })
      }
      toast.success(value ? 'Doctor team link saved' : 'Doctor team link removed')
    } catch (error) {
      toast.error(error.message || 'Could not save the doctor team link')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-gap">
      {!canManage && <div className="lock-note">Only a hospital administrator can change workplace links.</div>}
      <Card>
        <CardHead title="Doctor team communication" />
        <p className="text-muted">Add the team’s WhatsApp group or chat link. Doctors will see it in their Doctor workspace.</p>
        <Field label="Doctor team group link" htmlFor="doctor-team-link" hint="Use the full secure link, starting with https://. Leave it empty to remove the link.">
          <Input id="doctor-team-link" type="url" inputMode="url" autoComplete="url" placeholder="https://chat.whatsapp.com/…" value={teamLink} disabled={!canManage || busy} onChange={(event) => setTeamLink(event.target.value)} />
        </Field>
        {canManage && <div className="row wrap">
          <Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save link'}</Button>
          {teamLink && <Button variant="quiet" disabled={busy} onClick={() => setTeamLink('')}>Remove link</Button>}
        </div>}
      </Card>
    </div>
  )
}
