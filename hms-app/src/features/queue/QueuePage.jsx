import WorklistFinder from '@/components/WorklistFinder'
import StaffName from '@/components/StaffName'
import {permits} from '../../../../backend/src/shared/doctor-level.js'
import { useMemo, useState } from 'react'
import { bedTakenBy, freeSpaces, wardFromInstructions } from '@/lib/wards'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { ROLE } from '@/auth/roles'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useNow } from '@/hooks/useNow'
import { useHospital } from '@/hooks/useHospital'
import { statusNote } from '@/lib/visitFlow'
import { useToast, usePageHeader, Button, Card, Pill, Select, Input, Modal, EmptyState, Field } from '@/components'
import { QUEUE_STATUSES, CLOSE_REASONS, routingDepartments } from '@/lib/hospital'
import { activeDoctors, eligibleDoctors, consultationRate, consultationRoute } from '@/lib/consultation'
import { naira, relativeTime } from '@/lib/format'
import { unsignedNoteBlocksClose } from '@/lib/consultationRecord'

export default function QueuePage() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const now = useNow()
  const { config } = useHospital()
  const departments = routingDepartments(config)
  const canManage = can(PERM.QUEUE_MANAGE)
  const canPlace = canManage || can(PERM.ADMISSIONS_RECORD)
  const canAcknowledge = canManage && user?.roles?.some((role) => [ROLE.DOCTOR, ROLE.NURSE].includes(role))
  const pharmacyStaff = !can(PERM.DASHBOARD_ADMIN) && (user?.roles || []).some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))

  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const [params, setParams] = useSearchParams()
  const admissionsView = params.get('view') === 'admissions'
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: roles } = useLiveQuery(() => repo.list('staff_roles'), [repo])
  const doctors = activeDoctors(staff, roles)
  const [assignment, setAssignment] = useState(null)
  const [savingAssignment, setSavingAssignment] = useState(false)
  const destination = departments.find((item) => item.id === assignment?.departmentId)
  const availableDoctors = eligibleDoctors(doctors, destination, assignment?.unitId)
  const fee = consultationRate(destination, assignment?.doctorId)
  const [acknowledging, setAcknowledging] = useState(null)
  const [admitting, setAdmitting] = useState(null)
  const [ward, setWard] = useState('')
  const wardSpaces = freeSpaces(config.wards.find((item) => item.name.toLowerCase() === ward.trim().toLowerCase()), visits, admitting?.id)
  const [bed, setBed] = useState('')
  const [decisionBy, setDecisionBy] = useState('')
  const [savingAdmission, setSavingAdmission] = useState(false)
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
    const doctor = availableDoctors.find((item) => item.id === assignment.doctorId)
    if (assignment.doctorId && !doctor) {
      toast.error('Choose an eligible doctor for this department and unit.')
      return
    }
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

  function openAdmission(visit) {
    // Prefill from the doctor's signed admission request when there is one.
    const request = visit.clinical?.consultation?.fields?.destination === 'admission' ? visit.clinical.consultation : null
    setWard(visit.admission?.ward || wardFromInstructions(config.wards, request?.fields?.destinationDetail))
    setBed(visit.admission?.bed || '')
    setDecisionBy(visit.admission?.decisionBy || request?.author || '')
    setAdmitting(visit)
  }

  async function admit() {
    if (!canPlace || !admitting || savingAdmission) return
    if (admitting.type !== 'inpatient' && !decisionBy.trim()) {
      toast.error('Enter the clinician who made the admission decision.')
      return
    }
    const holder = bedTakenBy(visits, ward, bed, admitting.id)
    if (holder) {
      toast.error(`${bed.trim()} in ${ward.trim()} is occupied by ${holder.patientName}. Choose another bed.`)
      return
    }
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
    if(user.roles.includes('doctor') && !permits(config.doctorPolicy,user.userId,'discharge'))return toast.error('A qualified doctor must review this discharge.')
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
      {admissionsView && canManage && !pharmacyStaff && user?.hospitalId === 'hosp_demo' && (
        <div className="q-actions mb-3">
          <a className="btn btn-quiet btn-sm" href="/ward-handoff-demo.html?view=desk">Open fictional admission placement walkthrough</a>
          <a className="btn btn-quiet btn-sm" href="/ward-handoff-demo.html?view=support">Open nursing workspace · support view</a>
        </div>
      )}
      <WorklistFinder rows={visible} hint="Find patient, visit or bed" open={visit=>{
        const card=document.getElementById('queue-'+visit.id)
        card?.focus({preventScroll:true})
        card?.scrollIntoView({block:'center'})
      }}/>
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
                <Card key={v.id} id={"queue-"+v.id} tabIndex={-1} className={`queue-card status-${s.row || 'none'}`}>
                  <div className="q-main">
                    <div className="q-name">{v.patientName}</div>
                    <div className="r-sub">
                      {v.dibiaId} · opened {relativeTime(v.openedAt, now)}{v.route?.doctor ? ` · ${v.route.doctor}` : ''}
                    </div>
                    {statusNote(v) && <div className="q-auto"><span className="q-auto-dot" aria-hidden="true" />{statusNote(v)}</div>}
                  </div>
                  {canManage && (
                    <Button className="q-edit-assignment" size="sm" variant="ghost" onClick={() => editAssignment(v)}>
                      Edit assignment
                    </Button>
                  )}
                  <div className="q-route">
                    {(!v.route?.emergency || v.route?.unit || !/^emergency$/i.test(v.route?.department?.trim() || '')) && (
                      <span>{[v.route?.department, v.route?.unit].filter(Boolean).join(' / ') || 'Not assigned'}</span>
                    )}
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
                    {v.type === 'inpatient' && <Pill tone="info" dot={false}>Admitted{v.admission?.ward ? `: ${v.admission.ward}${v.admission.bed ? ` · ${v.admission.bed}` : ''}` : ' · Placement pending'}</Pill>}
                    {user.hospitalId === 'hosp_demo' && !pharmacyStaff && canManage &&
                      ['admission', 'complete', 'referral', 'followup'].includes(v.clinical?.consultation?.fields?.destination) &&
                      !(v.type === 'inpatient' && v.clinical.consultation.fields.destination === 'admission') &&
                      <Pill tone="info">{{ admission: 'Admission requested', complete: 'Ready to close',
                        referral: 'Referral requested', followup: 'Follow-up requested' }[v.clinical.consultation.fields.destination]}</Pill>}
                    {v.hmo && <Pill tone="info" dot={false}>{v.hmo.scheme || 'HMO'}</Pill>}
                    {!canManage && <Pill tone={s.tone}>{s.label}</Pill>}
                  </div>
                  {!canManage && canPlace && !pharmacyStaff && <Button size="sm" variant="ghost" onClick={() => openAdmission(v)}>
                    {v.type === 'inpatient' ? 'Update placement' : 'Record admission'}
                  </Button>}
                  {canManage && (
                    <div className="q-actions">
                      <Select className="q-override" aria-label={`Correct the status for ${v.patientName} (it updates by itself)`} title="Updates by itself. Change only to correct it." value={v.status} onChange={(e) => setStatus(v, e.target.value)}>
                        {QUEUE_STATUSES.map((o) => (
                          <option key={o.key} value={o.key}>{o.label}</option>
                        ))}
                      </Select>
                      {!pharmacyStaff && <Button size="sm" variant="ghost" onClick={() => openAdmission(v)}>{v.type === 'inpatient' ? 'Update placement' : 'Record admission'}</Button>}
                      <Button size="sm" variant={v.status === 'pending_discharge' ? 'primary' : 'ghost'} onClick={() => { setClosing(v); setReason('discharged') }}>
                        {v.status === 'pending_discharge' ? 'Discharge' : 'Close visit'}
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
            <Select id="assignment-unit" value={assignment.unitId} onChange={(e) => setAssignment({ ...assignment, unitId: e.target.value, doctorId: '' })}>
              <option value="">Department queue</option>
              {destination.units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
            </Select>
          </Field>}
          <Field label="Doctor" htmlFor="assignment-doctor">
            <Select id="assignment-doctor" disabled={!destination && !assignment.visit.emergencyHandoff} value={assignment.doctorId} onChange={(e) => setAssignment({ ...assignment, doctorId: e.target.value })}>
              <option value="">Unassigned</option>
              {assignment.doctorId && !availableDoctors.some((doctor) => doctor.id === assignment.doctorId) &&
                <option value={assignment.doctorId} disabled>Current doctor is no longer eligible</option>}
              {availableDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} ({naira(consultationRate(destination, doctor.id))})</option>)}
            </Select>
          </Field>
          {assignment.visit.emergencyHandoff
            ? <p>Emergency assignment leaves the consultation charges as recorded.</p>
            : <p>Consultation fee {naira(fee)}. If a payment exists, the bill records the difference as an adjustment.</p>}
        </div>
      </Modal>}

      {admitting && (
        <Modal title={`${admitting.type === 'inpatient' ? 'Update placement for' : 'Record admission for'} ${admitting.patientName}`} onClose={() => !savingAdmission && setAdmitting(null)} labelledBy="admit-title" actions={<><Button variant="ghost" disabled={savingAdmission} onClick={() => setAdmitting(null)}>Cancel</Button><Button variant="primary" disabled={savingAdmission} onClick={admit}>{admitting.type === 'inpatient' ? 'Update placement' : 'Record admission'}</Button></>}>
          <p className="mb-2">Use this after the clinical decision to admit. You can record a verbal handover and add the placement when a space is available.</p>
          {admitting.type !== 'inpatient' && <p className="mb-2">Configured admission and stay charges start when the admission is recorded.</p>}
          <Field label="Clinician who authorised admission" required={admitting.type !== 'inpatient'} htmlFor="admission-clinician"><StaffName id="admission-clinician" value={decisionBy} onChange={(e) => setDecisionBy(e.target.value)} /></Field>
          <Field label="Ward or room (if assigned)" htmlFor="ward"><Input id="ward" list="admission-wards" value={ward} onChange={(e) => setWard(e.target.value)} /><datalist id="admission-wards">{config.wards.map((item) => <option key={item.id} value={item.name} />)}</datalist></Field>
          <Field label="Bed or space (if assigned)" htmlFor="admission-bed" hint={ward.trim() && config.wards.some((item) => item.name.toLowerCase() === ward.trim().toLowerCase()) ? `${wardSpaces.length} free in ${ward.trim()}` : undefined}><Input id="admission-bed" list="admission-spaces" value={bed} onChange={(e) => setBed(e.target.value)} /><datalist id="admission-spaces">{wardSpaces.map((space) => <option key={space} value={space} />)}</datalist></Field>
        </Modal>
      )}

      {closing && (
        <Modal
          title={`Close visit for ${closing.patientName}?`}
          onClose={() => setClosing(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setClosing(null)}>Cancel</Button>
              <Button variant="primary" disabled={Boolean(unsignedNoteBlocksClose(closing, reason))} onClick={closeVisit}>Close visit</Button>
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
          {unsignedNoteBlocksClose(closing, reason) && <p className="text-critical mt-2" role="alert">{unsignedNoteBlocksClose(closing, reason)}</p>}
        </Modal>
      )}
    </>
  )
}
