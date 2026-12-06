import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { ROLE } from '@/auth/roles'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useNow } from '@/hooks/useNow'
import { useHospital } from '@/hooks/useHospital'
import { useToast, usePageHeader, Button, Card, Pill, Select, Input, Modal, EmptyState, Field } from '@/components'
import { QUEUE_STATUSES, CLOSE_REASONS, routingDepartments } from '@/lib/hospital'
import { activeDoctors, consultationRate, consultationRoute } from '@/lib/consultation'
import { naira, relativeTime } from '@/lib/format'

export default function QueuePage() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const now = useNow()
  const { config } = useHospital()
  const departments = routingDepartments(config)
  const canManage = can(PERM.QUEUE_MANAGE)
  const canAcknowledge = canManage && user?.roles?.some((role) => [ROLE.DOCTOR, ROLE.NURSE].includes(role))
  const pharmacyStaff = !can(PERM.DASHBOARD_ADMIN) && (user?.roles || []).some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))

  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: roles } = useLiveQuery(() => repo.list('staff_roles'), [repo])
  const doctors = activeDoctors(staff, roles)
  const [assignment, setAssignment] = useState(null)
  const [savingAssignment, setSavingAssignment] = useState(false)
  const destination = departments.find((item) => item.id === assignment?.departmentId)
  const fee = consultationRate(destination, assignment?.doctorId)
  const [acknowledging, setAcknowledging] = useState(null)
  const [admitting, setAdmitting] = useState(null)
  const [ward, setWard] = useState('')
  const [closing, setClosing] = useState(null)
  const [reason, setReason] = useState('discharged')

  const open = useMemo(
    () =>
      (visits || [])
        .filter((v) => v.status !== 'closed' && (!pharmacyStaff || v.status === 'at_pharmacy'))
        .sort((a, b) => Number(!!b.route?.emergency) - Number(!!a.route?.emergency) || new Date(a.openedAt) - new Date(b.openedAt)),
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

  async function acknowledgeEmergency(visit) {
    setAcknowledging(visit.id)
    try {
      await repo.updateVisit(visit.id, {
        emergencyHandoff: {
          ...visit.emergencyHandoff,
          acknowledgedAt: new Date().toISOString(),
          acknowledgedBy: user.userId,
        },
      }, { actorId: user.userId, action: 'visit.emergency_acknowledged' })
    } catch (err) {
      toast.error(err.message || 'Could not acknowledge the emergency')
    } finally {
      setAcknowledging(null)
    }
  }

  async function setStatus(v, status) {
    try {
      await repo.updateVisit(v.id, { status }, { actorId: user.userId, action: 'visit.status' })
    } catch (err) {
      toast.error(err.message || 'Could not update the visit')
    }
  }

  function editAssignment(visit) {
    const doctor = doctors.find((item) => visit.route?.doctorId ? item.id === visit.route.doctorId : item.name === visit.route?.doctor)
    setAssignment({ visit, departmentId: visit.route?.departmentId || '', unitId: visit.route?.unitId || '', doctorId: doctor?.id || '' })
  }

  async function saveAssignment() {
    if (savingAssignment) return
    const doctor = doctors.find((item) => item.id === assignment.doctorId)
    const route = consultationRoute(destination, assignment.unitId, doctor)
    if (assignment.visit.emergencyHandoff && !destination) {
      route.department = assignment.visit.route.department
      route.emergency = assignment.visit.route.emergency
    }
    setSavingAssignment(true)
    try {
      await repo.correctVisitAssignment(assignment.visit.id, route, fee, user.userId)
      toast.success('Assignment saved')
      setAssignment(null)
    } catch (err) {
      toast.error(err.message || 'Could not save the assignment')
    } finally {
      setSavingAssignment(false)
    }
  }

  async function admit() {
    try {
      await repo.updateVisit(
        admitting.id,
        { type: 'inpatient', admission: { admittedAt: new Date().toISOString(), ward: ward.trim() } },
        { actorId: user.userId, action: 'visit.admitted' },
      )
      toast.success(`${admitting.patientName} admitted`)
      setAdmitting(null)
      setWard('')
    } catch (err) {
      toast.error(err.message || 'Could not admit the patient')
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

  if (visits && open.length === 0) {
    return <EmptyState icon="queue" title="No open visits" hint="Patients appear here as soon as reception opens a visit." />
  }

  return (
    <>
      {QUEUE_STATUSES.map((s) => {
        const rows = open.filter((v) => v.status === s.key)
        if (!rows.length && s.key !== 'waiting') return null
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
                    {v.emergencyHandoff && <Pill tone={v.emergencyHandoff.acknowledgedAt ? 'active' : 'pending'}>
                      {v.emergencyHandoff.acknowledgedAt ? 'Clinical handoff acknowledged' : 'Awaiting clinical acknowledgement'}
                    </Pill>}
                    {canAcknowledge && v.emergencyHandoff && !v.emergencyHandoff.acknowledgedAt && (
                      <Button size="sm" variant="secondary" disabled={acknowledging !== null} onClick={() => acknowledgeEmergency(v)}>
                        Acknowledge handoff
                      </Button>
                    )}
                    {v.type === 'inpatient' && <Pill tone="info" dot={false}>Admitted{v.admission?.ward ? `: ${v.admission.ward}` : ''}</Pill>}
                    {v.hmo && <Pill tone="info" dot={false}>{v.hmo.scheme || 'HMO'}</Pill>}
                    {!canManage && <Pill tone={s.tone}>{s.label}</Pill>}
                  </div>
                  <div className="q-route">
                    <span>{[v.route?.department, v.route?.unit].filter(Boolean).join(' / ') || 'Not assigned'}</span>
                    {canManage && <Button size="sm" variant="ghost" onClick={() => editAssignment(v)}>Edit assignment</Button>}
                  </div>
                  {canManage && (
                    <div className="q-actions">
                      <Select aria-label={`Status for ${v.patientName}`} value={v.status} onChange={(e) => setStatus(v, e.target.value)}>
                        {QUEUE_STATUSES.map((o) => (
                          <option key={o.key} value={o.key}>{o.label}</option>
                        ))}
                      </Select>
                      {v.type !== 'inpatient' && <Button size="sm" variant="ghost" onClick={() => { setAdmitting(v); setWard('') }}>Admit</Button>}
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

      {assignment && <Modal title={`Edit assignment for ${assignment.visit.patientName}`} onClose={() => !savingAssignment && setAssignment(null)}
        actions={<Button variant="primary" disabled={savingAssignment} onClick={saveAssignment}>Save assignment</Button>}>
        <div className="stack-gap">
          <Field label="Department" htmlFor="assignment-department">
            <Select id="assignment-department" value={assignment.departmentId} onChange={(e) => setAssignment({ ...assignment, departmentId: e.target.value, unitId: '', doctorId: '' })}>
              <option value="">{assignment.visit.emergencyHandoff ? 'Emergency queue' : 'Not assigned'}</option>
              {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
            </Select>
          </Field>
          {!!destination?.units?.length && <Field label="Unit" htmlFor="assignment-unit">
            <Select id="assignment-unit" value={assignment.unitId} onChange={(e) => setAssignment({ ...assignment, unitId: e.target.value })}>
              <option value="">Department queue</option>
              {destination.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
            </Select>
          </Field>}
          <Field label="Doctor" htmlFor="assignment-doctor">
            <Select id="assignment-doctor" disabled={!destination && !assignment.visit.emergencyHandoff} value={assignment.doctorId} onChange={(e) => setAssignment({ ...assignment, doctorId: e.target.value })}>
              <option value="">Unassigned</option>
              {doctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} ({naira(consultationRate(destination, doctor.id))})</option>)}
            </Select>
          </Field>
          {assignment.visit.emergencyHandoff
            ? <p>Emergency assignment leaves the consultation charges as recorded.</p>
            : <p>Consultation fee {naira(fee)}. If a payment exists, the bill records the difference as an adjustment.</p>}
        </div>
      </Modal>}

      {admitting && (
        <Modal title={`Admit ${admitting.patientName}?`} onClose={() => setAdmitting(null)} labelledBy="admit-title" actions={<><Button variant="ghost" onClick={() => setAdmitting(null)}>Cancel</Button><Button variant="primary" onClick={admit}>Admit patient</Button></>}>
          <p className="mb-2">The admission fee, the bed for each day of stay and the daily levy are added to the bill automatically.</p>
          <Field label="Ward or bed" htmlFor="ward"><Input id="ward" value={ward} onChange={(e) => setWard(e.target.value)} placeholder="e.g. Male ward, bed 4" /></Field>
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
