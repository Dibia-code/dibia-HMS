import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { ROLE } from '@/auth/roles'
import { useRepo, useSyncEngine } from '@/data/RepositoryContext'
import { useHospital } from '@/hooks/useHospital'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { Button, Card, CardHead, Field, Input, Select, usePageHeader, useToast } from '@/components'
import './wardSettings.css'

export default function WardSettings() {
  const { user } = useAuth()
  const repo = useRepo()
  const sync = useSyncEngine()
  const { config } = useHospital()
  const toast = useToast()
  const [draft, setDraft] = useState(null)
  const [busy, setBusy] = useState(false)
  const roles = user.roles || []
  const admin = roles.some((role) => [ROLE.CEO_OWNER, ROLE.FACILITY_ADMIN, ROLE.SUPER_ADMIN].includes(role))
  const nursing = roles.includes(ROLE.NURSE)
  const { data: staff } = useLiveQuery(() => admin ? repo.withScope({ branchId: null }).list('staff') : [], [repo, admin])
  const { data: links } = useLiveQuery(() => admin ? repo.withScope({ branchId: null }).list('staff_roles') : [], [repo, admin])
  const nurseIds = new Set((links || []).filter((link) => link.role === ROLE.NURSE).map((link) => link.staffId))
  const leads = (staff || []).filter((member) => nurseIds.has(member.id) && member.active !== false && (!sync.remote.configured || member.authUserId))
  const wards = config.wards.filter((ward) => admin || (nursing && ward.leadId === user.userId))

  usePageHeader({ title: 'Ward settings', subtitle: 'Set up rooms and beds and assign ward leads' }, [])

  async function save(event) {
    event.preventDefault()
    if (!draft || busy || !(admin || wards.some((ward) => ward.id === draft.id))) return
    const name = draft.name.trim()
    const spaces = draft.spaces.split('\n').map((space) => space.trim()).filter(Boolean)
    if (!name || spaces.length > 200 || spaces.some((space) => space.length > 80) ||
        new Set(spaces.map((space) => space.toLowerCase())).size !== spaces.length) {
      toast.error('Enter a ward name and unique room or bed labels')
      return
    }
    setBusy(true)
    try {
      const ward = { id: draft.id, name, spaces, leadId: draft.leadId || null }
      if (sync.remote.configured) {
        const response = await sync.remote.request(`${sync.remote.baseUrl}/settings/wards/${ward.id}`, {
          method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(ward),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.message || 'Could not save the ward')
        window.dispatchEvent(new CustomEvent('dibia:hospital-settings-updated', { detail: data.settings }))
      } else {
        if (config.wards.some((item) => item.id !== ward.id && item.name.toLowerCase() === name.toLowerCase())) throw new Error('A ward already uses this name')
        await repo.update('hospitals', user.hospitalId, { wards: [...config.wards.filter((item) => item.id !== ward.id), ward] })
      }
      toast.success('Ward saved')
      setDraft(null)
    } catch (error) {
      toast.error(error.message || 'Could not save the ward')
    } finally {
      setBusy(false)
    }
  }

  async function saveCover(wardCover) {
    if (!admin || busy || wardCover === config.wardCover) return
    setBusy(true)
    try {
      if (sync.remote.configured) {
        const response = await sync.remote.request(`${sync.remote.baseUrl}/settings/ward-cover`, {
          method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ wardCover }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.message || 'Could not save ward cover')
        window.dispatchEvent(new CustomEvent('dibia:hospital-settings-updated', { detail: data.settings }))
      } else {
        await repo.update('hospitals', user.hospitalId, { wardCover })
      }
      toast.success('Ward cover saved')
    } catch (error) {
      toast.error(error.message || 'Could not save ward cover')
    } finally {
      setBusy(false)
    }
  }

  return <div className="stack-gap">
    {admin && <Card>
      <CardHead title="Ward cover when no registered nurse is on duty" />
      <fieldset className="ward-cover-options" disabled={busy}>
        <legend className="sr-only">Ward cover policy</legend>
        <label className="ward-cover-option">
          <input type="radio" name="ward-cover" checked={config.wardCover !== 'rn_only'} onChange={() => saveCover('flexible')} />
          <span><strong>Doctors and nursing support can cover (recommended)</strong>
            <span className="r-sub">For facilities that often have no RN on a shift. A doctor, or a nursing-support staff member (auxiliary nurse, CHEW) working under a named supervisor, can take ward duty, record observations and give medicines. Every entry shows who covered.</span></span>
        </label>
        <label className="ward-cover-option">
          <input type="radio" name="ward-cover" checked={config.wardCover === 'rn_only'} onChange={() => saveCover('rn_only')} />
          <span><strong>Registered nurses only</strong>
            <span className="r-sub">Only nurses with a verified NMCN licence can hold ward duty and give medicines. Without one, the ward shows a coverage gap.</span></span>
        </label>
      </fieldset>
    </Card>}
    <Card>
      <CardHead title={admin ? 'Hospital wards' : 'Your assigned wards'}>
        {admin && <Button variant="primary" disabled={busy} onClick={() => setDraft({ id: crypto.randomUUID(), name: '', spaces: '', leadId: '' })}>Add ward</Button>}
      </CardHead>
      {wards.length ? wards.map((ward) => <div className="row-line" key={ward.id}>
        <span className="grow"><strong>{ward.name}</strong><span className="r-sub">{ward.spaces.length} configured spaces · {ward.leadId ? 'Ward lead assigned' : 'No ward lead assigned'}</span></span>
        <Button variant="quiet" disabled={busy} onClick={() => setDraft({ ...ward, spaces: ward.spaces.join('\n') })}>Edit {ward.name}</Button>
      </div>) : <p className="text-muted">{admin ? 'Add the first ward or patient room.' : 'No ward has been assigned to you.'}</p>}
    </Card>
    {draft && <Card>
      <CardHead title="Ward details" />
      <form onSubmit={save}>
        <Field label="Ward name" htmlFor="ward-name"><Input id="ward-name" required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
        <Field label="Rooms and beds" htmlFor="ward-spaces" hint="Enter one label per line, for example Room 2 · Bed A."><textarea className="input" id="ward-spaces" rows={5} value={draft.spaces} onChange={(event) => setDraft({ ...draft, spaces: event.target.value })} /></Field>
        {admin && <Field label="Ward lead" htmlFor="ward-lead" hint="Assign a registered nursing staff member responsible for this ward.">
          <Select id="ward-lead" value={draft.leadId || ''} onChange={(event) => setDraft({ ...draft, leadId: event.target.value })}>
            <option value="">No ward lead assigned</option>
            {draft.leadId && !leads.some((member) => (member.authUserId || member.id) === draft.leadId) && <option value={draft.leadId}>Previously assigned account</option>}
            {leads.map((member) => <option key={member.id} value={member.authUserId || member.id}>{member.name}</option>)}
          </Select>
        </Field>}
        <div className="row"><Button disabled={busy} onClick={() => setDraft(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save ward'}</Button></div>
      </form>
    </Card>}
  </div>
}
