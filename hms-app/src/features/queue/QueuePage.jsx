import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useNow } from '@/hooks/useNow'
import { useHospital } from '@/hooks/useHospital'
import { useToast, usePageHeader, Button, Card, Pill, Select, Input, Modal, EmptyState, Field } from '@/components'
import { QUEUE_STATUSES, CLOSE_REASONS, routingDepartments } from '@/lib/hospital'
import { relativeTime } from '@/lib/format'

export default function QueuePage() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const now = useNow()
  const { config } = useHospital()
  const departments = routingDepartments(config)
  const canManage = can(PERM.QUEUE_MANAGE)
  const pharmacyStaff = !can(PERM.DASHBOARD_ADMIN) && (user?.roles || []).some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))

  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const [params, setParams] = useSearchParams()
  const admissionsView = params.get('view') === 'admissions'
  const [admitting, setAdmitting] = useState(null)
  const [ward, setWard] = useState('')
  const wardSpaces = config.wards.find((item) => item.name === ward.trim())?.spaces || []
  const [bed, setBed] = useState('')
  const [decisionBy, setDecisionBy] = useState('')
  const [savingAdmission, setSavingAdmission] = useState(false)
  const [closing, setClosing] = useState(null)
  const [reason, setReason] = useState('discharged')

  const open = useMemo(
    () =>
      (visits || [])
        .filter((v) => v.status !== 'closed' && (!pharmacyStaff || v.status === 'at_pharmacy'))
        .sort((a, b) => new Date(a.openedAt) - new Date(b.openedAt)),
    [visits, pharmacyStaff],
  )

  usePageHeader(
    {
      title: 'Queue',
      subtitle: `${open.length} open visit${open.length === 1 ? '' : 's'}`,
      actions: can(PERM.PATIENTS_MANAGE) ? (
        <Link to={`/${user.hospitalSlug}/reception`} className="btn btn-primary">
          Register patient
        </Link>
      ) : null,
    },
    [open.length, user.hospitalSlug],
  )

  async function setStatus(v, status) {
    try {
      await repo.updateVisit(v.id, { status }, { actorId: user.userId, action: 'visit.status' })
    } catch (err) {
      toast.error(err.message || 'Could not update the visit')
    }
  }

  async function setDepartment(v, departmentId) {
    const dept = departments.find((d) => d.id === departmentId)
    try {
      await repo.updateVisit(
        v.id,
        {
          route: {
            ...v.route,
            departmentId: dept?.id || null,
            department: dept?.name || '',
            emergency: dept ? dept.name.toLowerCase() === 'emergency' : false,
          },
        },
        { actorId: user.userId, action: 'visit.reassigned' },
      )
    } catch (err) {
      toast.error(err.message || 'Could not reassign the patient')
    }
  }

  function openAdmission(visit) {
    setWard(visit.admission?.ward || '')
    setBed(visit.admission?.bed || '')
    setDecisionBy(visit.admission?.decisionBy || visit.route?.doctor || '')
    setAdmitting(visit)
  }

  async function admit() {
    if (!admitting || savingAdmission) return
    setSavingAdmission(true)
    try {
      const now = new Date().toISOString()
      const previous = admitting.admission || {}
      const admission = {
        ...previous,
        admittedAt: previous.admittedAt || now,
        recordedBy: previous.recordedBy || user.userId,
        decisionBy: decisionBy.trim(),
        ward: ward.trim(),
        bed: bed.trim(),
        placementUpdatedAt: now,
        placementUpdatedBy: user.userId,
      }
      await repo.updateVisit(
        admitting.id,
        { type: 'inpatient', admission },
        { actorId: user.userId, action: admitting.type === 'inpatient' ? 'visit.placement_updated' : 'visit.admitted' },
      )
      toast.success(admitting.type === 'inpatient' ? 'Placement updated' : 'Admission recorded')
      setAdmitting(null)
      setWard('')
    } catch (err) {
      toast.error(err.message || 'Could not record the admission')
    } finally {
      setSavingAdmission(false)
    }
  }

  async function closeVisit() {
    try {
      await repo.updateVisit(
        closing.id,
        {
          status: 'closed', closedReason: reason, closedAt: new Date().toISOString(),
          ...(closing.type === 'inpatient' ? { admission: { ...closing.admission, dischargedAt: new Date().toISOString() } } : {}),
        },
        { actorId: user.userId, action: 'visit.closed' },
      )
      toast.success('Visit closed')
      setClosing(null)
    } catch (err) {
      toast.error(err.message || 'Could not close the visit')
    }
  }

  const visible = admissionsView ? open.filter((visit) => visit.type === 'inpatient') : open

  return (
    <>
      {!pharmacyStaff && <div className="mb-3">
        <Button variant={admissionsView ? 'quiet' : 'primary'} aria-pressed={!admissionsView} onClick={() => setParams({})}>All visits</Button>
        <Button variant={admissionsView ? 'primary' : 'quiet'} aria-pressed={admissionsView} onClick={() => setParams({ view: 'admissions' })}>Admissions</Button>
      </div>}
      {visits && visible.length === 0 && <EmptyState icon="queue" title={admissionsView ? 'No current admissions' : 'No open visits'} />}
      {visible.length > 0 && QUEUE_STATUSES.map((s) => {
        const rows = visible.filter((v) => v.status === s.key)
        if (!rows.length && (admissionsView || s.key !== 'waiting')) return null
        return (
          <section key={s.key} className="queue-group">
            <div className="section-label row">
              <span>{s.label}</span>
              <span className="count-badge">{rows.length}</span>
            </div>
            {rows.length === 0 ? (
              <Card className="status-none"><span className="text-muted">Nobody waiting.</span></Card>
            ) : (
              rows.map((v) => (
                <Card key={v.id} className={`queue-card status-${s.row || 'none'}`}>
                  <div className="q-main">
                    <div className="q-name">{v.patientName}</div>
                    <div className="r-sub">
                      {v.dibiaId} · opened {relativeTime(v.openedAt, now)}{v.route?.doctor ? ` · ${v.route.doctor}` : ''}
                    </div>
                  </div>
                  <div className="q-chips">
                    {v.route?.emergency && <Pill tone="critical">Emergency</Pill>}
                    {v.type === 'inpatient' && <Pill tone="info" dot={false}>Admitted{v.admission?.ward ? `: ${v.admission.ward}${v.admission.bed ? ` · ${v.admission.bed}` : ''}` : ' · Placement pending'}</Pill>}
                    {v.hmo && <Pill tone="info" dot={false}>{v.hmo.scheme || 'HMO'}</Pill>}
                    {!canManage && <Pill tone={s.tone}>{s.label}</Pill>}
                  </div>
                  <div className="q-route">
                    {canManage ? (
                      <Select
                        aria-label={`Department for ${v.patientName}`}
                        value={v.route?.departmentId || ''}
                        onChange={(e) => setDepartment(v, e.target.value)}
                      >
                        <option value="">Not assigned</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>{d.name}</option>
                        ))}
                      </Select>
                    ) : (
                      <span>{v.route?.department || 'Not assigned'}{v.route?.doctor ? `, ${v.route.doctor}` : ''}</span>
                    )}
                  </div>
                  {canManage && (
                    <div className="q-actions">
                      <Select aria-label={`Status for ${v.patientName}`} value={v.status} onChange={(e) => setStatus(v, e.target.value)}>
                        {!pharmacyStaff && <div className="mb-3">
        <Button variant={admissionsView ? 'quiet' : 'primary'} aria-pressed={!admissionsView} onClick={() => setParams({})}>All visits</Button>
        <Button variant={admissionsView ? 'primary' : 'quiet'} aria-pressed={admissionsView} onClick={() => setParams({ view: 'admissions' })}>Admissions</Button>
      </div>}
      {visits && visible.length === 0 && <EmptyState icon="queue" title={admissionsView ? 'No current admissions' : 'No open visits'} />}
      {visible.length > 0 && QUEUE_STATUSES.map((o) => (
                          <option key={o.key} value={o.key}>{o.label}</option>
                        ))}
                      </Select>
                      {!pharmacyStaff && <Button size="sm" variant="ghost" onClick={() => openAdmission(v)}>{v.type === 'inpatient' ? 'Update placement' : 'Record admission'}</Button>}
                      <Button size="sm" variant="ghost" onClick={() => { setClosing(v); setReason('discharged') }}>
                        Close visit
                      </Button>
                    </div>
                  )}
                </Card>
              ))
            )}
          </section>
        )
      })}

      {admitting && (
        <Modal title={`${admitting.type === 'inpatient' ? 'Update placement for' : 'Record admission for'} ${admitting.patientName}`} onClose={() => !savingAdmission && setAdmitting(null)} labelledBy="admit-title" actions={<><Button variant="ghost" disabled={savingAdmission} onClick={() => setAdmitting(null)}>Cancel</Button><Button variant="primary" disabled={savingAdmission} onClick={admit}>{admitting.type === 'inpatient' ? 'Update placement' : 'Record admission'}</Button></>}>
          <p className="mb-2">Use this after the clinical decision to admit. You can record a verbal handover and add the placement when a space is available.</p>
          {admitting.type !== 'inpatient' && <p className="mb-2">Configured admission and stay charges start when the admission is recorded.</p>}
          <Field label="Admitting clinician (if known)" htmlFor="admission-clinician"><Input id="admission-clinician" value={decisionBy} onChange={(e) => setDecisionBy(e.target.value)} /></Field>
          <Field label="Ward or room (if assigned)" htmlFor="ward"><Input id="ward" list="admission-wards" value={ward} onChange={(e) => setWard(e.target.value)} /><datalist id="admission-wards">{config.wards.map((item) => <option key={item.id} value={item.name} />)}</datalist></Field>
          <Field label="Bed or space (if assigned)" htmlFor="admission-bed"><Input id="admission-bed" list="admission-spaces" value={bed} onChange={(e) => setBed(e.target.value)} /><datalist id="admission-spaces">{wardSpaces.map((space) => <option key={space} value={space} />)}</datalist></Field>
        </Modal>
      )}

      {closing && (
        <Modal
          title={`Close visit for ${closing.patientName}?`}
          onClose={() => setClosing(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setClosing(null)}>Cancel</Button>
              <Button variant="primary" onClick={closeVisit}>Close visit</Button>
            </>
          }
        >
          <p className="mb-2">The patient leaves the queue. Their bill stays available to the cashier.</p>
          <Field label="Reason" htmlFor="reason">
            <Select id="reason" value={reason} onChange={(e) => setReason(e.target.value)}>
              {CLOSE_REASONS.map((r) => (
                <option key={r.key} value={r.key}>{r.label}</option>
              ))}
            </Select>
          </Field>
        </Modal>
      )}
    </>
  )
}
