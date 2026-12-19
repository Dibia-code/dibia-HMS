import { occupiedSpaces } from '@/lib/wards'
import { LABOUR_CHARTS } from '@/lib/labourCareGuide'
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
  const {data: visits} = useLiveQuery(() => repo.list('visits'), [repo])
  const [room, setRoom] = useState('')
  const [bed, setBed] = useState('')
  const [busy, setBusy] = useState(false)
  const roles = user.roles || []
  const admin = roles.some((role) => [ROLE.CEO_OWNER, ROLE.FACILITY_ADMIN, ROLE.SUPER_ADMIN].includes(role))
  const nursing = roles.includes(ROLE.NURSE)
  const { data: staff } = useLiveQuery(() => admin ? repo.withScope({ branchId: null }).list('staff') : [], [repo, admin])
  const { data: links } = useLiveQuery(() => admin ? repo.withScope({ branchId: null }).list('staff_roles') : [], [repo, admin])
  const nurseIds = new Set((links || []).filter((link) => link.role === ROLE.NURSE).map((link) => link.staffId))
  const leads = (staff || []).filter((member) => nurseIds.has(member.id) && member.active !== false && member.id !== 'st_h_chew' && (!sync.remote.configured || member.authUserId))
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
    const previous = wards.find(w => w.id === draft.id)
    if (previous) {
      const occupied = occupiedSpaces(visits,previous.name)
      if (occupied.size && (previous.name !== name || [...occupied.keys()].some(key => !spaces.some(s => s.toLowerCase() === key)))) {
        toast.error('Transfer patients before renaming an occupied ward or removing an occupied bed.')
        return
      }
    }
    setBusy(true)
    try {
      const ward = { memberIds: draft.memberIds || [], id: draft.id, name, spaces, leadId: draft.leadId || null, labourChart: draft.labourChart || null }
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

  async function saveLabourChart(labourChart) {
    if (!admin || busy || labourChart === config.labourChart) return
    setBusy(true)
    try {
      if (sync.remote.configured) {
        const response = await sync.remote.request(`${sync.remote.baseUrl}/settings/labour-chart`, {
          method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ labourChart }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.message || 'Could not save the labour chart')
        window.dispatchEvent(new CustomEvent('dibia:hospital-settings-updated', { detail: data.settings }))
      } else {
        await repo.update('hospitals', user.hospitalId, { labourChart })
      }
      toast.success('Labour chart saved')
    } catch (error) {
      toast.error(error.message || 'Could not save the labour chart')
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
        {[
          ['rn_only','RN roster in place','During a gap, escalate to the duty lead. The incoming verified RN must take duty before signing nursing entries.'],
          ['no_rn','No registered nurse on staff','Pause nursing sign-off. Escalate for qualified cover or transfer and check facility licensing requirements. Authorised staff can record placement and operational notes.']
        ].map(([value,title,hint]) => <label className="ward-cover-option" key={value}>
          <input type="radio" name="ward-cover" checked={config.wardCover === value} onChange={() => saveCover(value)}/>
          <span><strong>{title}</strong><span className="r-sub">{hint}</span></span>
        </label>)}
      </fieldset>
    </Card>}
    {admin && <Card>
      <CardHead title="Labour chart" />
      <p className="text-muted">Which chart midwives and doctors use for women in labour. A ward can choose differently below. A labour already started keeps the chart it started on.</p>
      <fieldset className="ward-cover-options" disabled={busy}>
        <legend className="sr-only">Hospital labour chart</legend>
        {[
          ['who', 'WHO partograph', 'Modified WHO partograph with alert and action lines. What most Nigerian midwives are trained on.'],
          ['lcg', 'WHO Labour Care Guide (2020)', 'No alert or action lines: each observation has an alert threshold, and progress is judged by time at each dilatation from 5 cm. Includes supportive care and a shared assessment and plan.'],
        ].map(([value, title, hint]) => <label className="ward-cover-option" key={value}>
          <input type="radio" name="labour-chart" checked={config.labourChart === value} onChange={() => saveLabourChart(value)} />
          <span><strong>{title}</strong><span className="r-sub">{hint}</span></span>
        </label>)}
      </fieldset>
    </Card>}
    <Card>
      <CardHead title={admin ? 'Hospital wards' : 'Your assigned wards'}>
        {admin && <Button variant="primary" disabled={busy} onClick={() => setDraft({ id: crypto.randomUUID(), name: '', spaces: '', leadId: '' })}>Add ward</Button>}
      </CardHead>
      {wards.length ? wards.map((ward) => <div className="row-line" key={ward.id}>
        <span className="grow"><strong>{ward.name}</strong><span className="r-sub">{occupiedSpaces(visits,ward.name).size} occupied / {ward.spaces.length} spaces · {ward.leadId ? leads.find(m => (m.authUserId || m.id) === ward.leadId)?.name || 'Lead assigned' : 'No lead'}</span></span>
        <Button variant="quiet" disabled={busy} onClick={() => setDraft({ ...ward, spaces: ward.spaces.join('\n') })}>Edit {ward.name}</Button>
      </div>) : <p className="text-muted">{admin ? 'Add the first ward or patient room.' : 'No ward has been assigned to you.'}</p>}
    </Card>
    {draft && <Card>
      <CardHead title="Ward details" />
      <form onSubmit={save}>
        <Field label="Ward name" htmlFor="ward-name"><Input id="ward-name" required maxLength={80} value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} /></Field>
        <div className="row">
          <Field label="Room"><Input placeholder="Room 2" value={room} onChange={e => setRoom(e.target.value)}/></Field>
          <Field label="Bed"><Input placeholder="Bed A" value={bed} onChange={e => setBed(e.target.value)}/></Field>
          <Button type="button" disabled={!room.trim() || !bed.trim()} onClick={() => {
            setDraft({...draft,spaces:[draft.spaces.trim(),room.trim()+' · '+bed.trim()].filter(Boolean).join('\n')})
            setBed('')
          }}>Add bed</Button>
        </div>
        {admin && <Field label="Labour chart for this ward" htmlFor="ward-labour" hint="Leave on the hospital default unless this ward works differently.">
          <Select id="ward-labour" value={draft.labourChart || ''} onChange={(event) => setDraft({ ...draft, labourChart: event.target.value || null })}>
            <option value="">Hospital default ({LABOUR_CHARTS.find(([k]) => k === config.labourChart)?.[1]})</option>
            {LABOUR_CHARTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </Select>
        </Field>}
        <Field label="Rooms and beds"  htmlFor="ward-spaces" hint="Enter one label per line, for example Room 2 · Bed A."><textarea className="input" id="ward-spaces" rows={5} value={draft.spaces} onChange={(event) => setDraft({ ...draft, spaces: event.target.value })} /></Field>
        {admin && <Field label="Ward lead" htmlFor="ward-lead" hint="Assign a registered nursing staff member responsible for this ward.">
          <Select id="ward-lead" value={draft.leadId || ''} onChange={(event) => setDraft({ ...draft, leadId: event.target.value })}>
            <option value="">No ward lead assigned</option>
            {draft.leadId && !leads.some((member) => (member.authUserId || member.id) === draft.leadId) && <option value={draft.leadId}>Previously assigned account</option>}
            {leads.map((member) => <option key={member.id} value={member.authUserId || member.id}>{member.name}</option>)}
          </Select>
        </Field>}
        {admin && <fieldset className="ward-cover-options">
          <legend>Ward team · assignment alone does not grant sign-off</legend>
          {(staff || []).filter(m => m.active !== false && (nurseIds.has(m.id) || m.permGrants?.includes('ward.support'))).map(m => {
            const id = m.authUserId || m.id
            const members = draft.memberIds || []
            return <label className="ward-cover-option" key={id}>
              <input type="checkbox" checked={members.includes(id)} onChange={e => setDraft({...draft,
                memberIds: e.target.checked ? [...members,id] : members.filter(item => item !== id)})}/>
              {m.name} · {m.profession || (nurseIds.has(m.id) ? 'Nursing' : 'Ward support')}
            </label>
          })}
        </fieldset>}
        <div className="row"><Button disabled={busy} onClick={() => setDraft(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>{busy ? 'Saving…' : 'Save ward'}</Button></div>
      </form>
    </Card>}
  </div>
}
