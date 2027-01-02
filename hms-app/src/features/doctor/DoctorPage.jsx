import {RequestsInbox} from './TeamRequests'
import {Beds} from '../stations/Beds'
import {useLocation} from 'react-router-dom'
import {useEffect} from 'react'
import WorklistFinder from '@/components/WorklistFinder'
import { DiagnosticOrderForm, ReleasedDiagnostic } from '@/features/diagnostics/DiagnosticsPage'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { ROLE } from '@/auth/roles'
import { usePageHeader, Card, CardHead, StatRow, StatCard, DataTable, Pill, Button, EmptyState, Select, useToast } from '@/components'
import { relativeTime } from '@/lib/format'
import { DoctorWardChart } from '@/features/ward/WardPage'
import ClinicalVisit from './ClinicalVisit'
import ConsultationPrescription from './ConsultationPrescription'
import PatientRecord from '@/features/reception/PatientRecord'
import { useHospital } from '@/hooks/useHospital'
import { canReviewVisit } from '@/lib/consultation'
import { routingDepartments } from '@/lib/hospital'
import { vitalsSummary } from '@/lib/triage'

function isAssigned(visit, user) {
  if (visit.route?.doctorId) return visit.route.doctorId === user?.userId
  return visit.route?.doctor ? visit.route.doctor === user?.name : visit.status === 'with_doctor'
}

function assignedToDoctor(visit, user, admin) {
  const pendingEmergency = visit.emergencyHandoff && !visit.emergencyHandoff.acknowledgedAt
  return visit.status !== 'closed' && (admin || pendingEmergency || isAssigned(visit, user))
}

export default function DoctorPage({ ward = false }) {
  const { user } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const [diagnosticVisit, setDiagnosticVisit] = useState(null)
  const { data: diagnostics } = useLiveQuery(() => repo.list('diagnostic_orders'), [repo])
  const [prescribing, setPrescribing] = useState(null)
  const { config } = useHospital()
  const [legacyWard, setLegacyWard] = useState(false)
  const clinicalWorkspace = user?.hospitalId === 'hosp_demo' || (user?.roles?.includes(ROLE.DOCTOR) && !user.permDenies?.includes('clinical.workspace'))
  const showWard = ward || legacyWard
  const [wardVisit, setWardVisit] = useState(null)
  const [selected, setSelected] = useState(null)
  const [worklistFilter, setWorklistFilter] = useState('active')
  const [wardFilter, setWardFilter] = useState('')
  const [patient, setPatient] = useState(null)
  const isAdmin = (user?.roles || []).some((role) => [ROLE.FACILITY_ADMIN, ROLE.CEO_OWNER, ROLE.SUPER_ADMIN].includes(role))
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: patients } = useLiveQuery(() => repo.list('patients'), [repo])
  const { data: prescriptions } = useLiveQuery(() => repo.list('prescriptions'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: staffRoles } = useLiveQuery(() => repo.list('staff_roles'), [repo])

  const patientById = useMemo(() => new Map((patients || []).map((item) => [item.id, item])), [patients])
  const queue = useMemo(
    () => (visits || []).filter((visit) => assignedToDoctor(visit, user, isAdmin)).sort((a, b) => new Date(a.openedAt) - new Date(b.openedAt)),
    [visits, user, isAdmin],
  )
  const mine = useMemo(
    () => (prescriptions || []).filter((item) => isAdmin || item.prescriber === user?.name || item.createdBy === user?.userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [prescriptions, user, isAdmin],
  )
  const departments = routingDepartments(config)
  const canOpen = (visit) => user?.roles?.includes(ROLE.DOCTOR) &&
    canReviewVisit(visit, { id: staff?.find(s=>s.authUserId===user.userId)?.id || user.userId, name: user.name }, departments)
  const demoVisits = (visits || []).filter((visit) => (visit.type === 'inpatient') === showWard && canOpen(visit))
  const wards = [...new Set(demoVisits.map((visit) => visit.admission?.ward).filter(Boolean))].sort()
  const worklist = clinicalWorkspace
    ? demoVisits.filter((visit) => showWard ? visit.status !== 'closed' && (!wardFilter || wardFilter === visit.admission?.ward) :
      worklistFilter === 'completed' ? Boolean(visit.clinical?.consultation) :
        !visit.clinical?.consultation && ['waiting', 'with_doctor'].includes(visit.status))
      // Emergencies come first, then patients handed over by Nursing, then by arrival.
      .sort((a, b) => showWard || worklistFilter === 'completed' ? 0
        : Boolean(b.route?.emergency) - Boolean(a.route?.emergency) || Boolean(b.clinical?.triage) - Boolean(a.clinical?.triage) ||
          new Date(a.openedAt) - new Date(b.openedAt))
    : queue.filter((visit) => (visit.type === 'inpatient') === showWard)
  const location=useLocation()
  useEffect(()=>{
    if(location.state?.resume) setSelected(location.state.resume)
  },[location.key,location.state])
  const activeVisit = demoVisits.find((visit) => visit.id === selected)
  const activePatient = activeVisit && patientById.get(activeVisit.patientId)
  const doctorIds = new Set((staffRoles || []).filter((link) => link.role === ROLE.DOCTOR).map((link) => link.staffId))
  const doctors = (staff || []).filter((member) => member.active !== false && doctorIds.has(member.id))

  usePageHeader(
    { title: clinicalWorkspace ? (showWard ? 'Ward rounds' : 'Consultations') : 'Doctor workspace', subtitle: `${user?.hospitalName || 'Hospital'} · clinical work at a glance` },
    [user?.hospitalName, clinicalWorkspace, showWard],
  )

  if (!isAdmin && !user?.roles?.includes(ROLE.DOCTOR)) {
    return <EmptyState icon="activity" title="Doctor workspace access required" />
  }

  if (wardVisit) return <>
    <Button variant="quiet" onClick={() => setWardVisit(null)}>Back to ward worklist</Button>
    <DoctorWardChart key={wardVisit} visitId={wardVisit} />
  </>

  if (activeVisit && activePatient) return <ClinicalVisit key={activeVisit.id} visit={activeVisit} bedRows={showWard && user.hospitalId==='hosp_demo'?demoVisits:null} onBed={setSelected} patient={activePatient}
    history={(visits || []).filter((visit) => visit.patientId === activePatient.id && visit.id !== activeVisit.id)}
    prescriptions={(prescriptions || []).filter((rx) => rx.patientId === activePatient.id)}
    onBack={() => setSelected(null)} />

  return (
    <>
      <RequestsInbox/>
      <div className="grid mt-3">
        <Card>
          <CardHead title={showWard ? 'Current admissions' : 'Consultation worklist'}>
            <Link className="btn btn-quiet btn-sm" to={`/${user.hospitalSlug}/queue${showWard ? "?view=admissions" : ""}`}>Open queue</Link>
          </CardHead>
           {showWard && user.hospitalId==='hosp_demo' && <Beds rows={demoVisits} open={v=>setSelected(v.id)}/>}
          {clinicalWorkspace && !showWard && worklist.length > 0 && (
            <p className="cell-sub mb-2">Select a patient to start or resume a consultation.</p>
          )}
          {user.hospitalId==='hosp_demo' && showWard && user.roles?.includes(ROLE.DOCTOR) && (
            <a className="btn btn-quiet btn-sm mb-2" href="/ward-handoff-demo.html?view=doctor">Open fictional ward round walkthrough</a>
          )}
          {clinicalWorkspace ? (showWard ? <div className="mb-2"><Select aria-label="Filter by ward" value={wardFilter} onChange={(event) => setWardFilter(event.target.value)}>
            <option value="">All wards</option>{wards.map((wardName) => <option key={wardName}>{wardName}</option>)}
          </Select></div> : <div className="mb-2">
            <Button variant={worklistFilter === 'active' ? 'primary' : 'quiet'} aria-pressed={worklistFilter === 'active'} onClick={() => setWorklistFilter('active')}>Active</Button>
            <Button variant={worklistFilter === 'completed' ? 'primary' : 'quiet'} aria-pressed={worklistFilter === 'completed'} onClick={() => setWorklistFilter('completed')}>Completed</Button>
          </div>) : <div className="mb-2">
            <Button variant={showWard ? 'quiet' : 'primary'} aria-pressed={!showWard} onClick={() => setLegacyWard(false)}>Consultations</Button>
            <Button variant={showWard ? 'primary' : 'quiet'} aria-pressed={showWard} onClick={() => setLegacyWard(true)}>Ward</Button>
          </div>}
          <WorklistFinder rows={worklist} hint={showWard?'Find patient, ward or bed':'Find patient or visit'} open={visit=>clinicalWorkspace && patientById.has(visit.patientId) ? setSelected(visit.id) : setPatient(patientById.get(visit.patientId) || null)}/>
          {worklist.length ? (
            <DataTable
              rows={worklist}
              onRowClick={(visit) => clinicalWorkspace && patientById.has(visit.patientId) ? setSelected(visit.id) : setPatient(patientById.get(visit.patientId) || null)}
              columns={[
                { key: 'patient', header: 'Patient', render: (visit) => <div><div className="cell-strong">{visit.patientName}</div><div className="cell-sub">{visit.dibiaId}</div></div> },
                ...(clinicalWorkspace ? [{
                  key: 'open', header: 'Action',
                  render: (visit) => patientById.has(visit.patientId) && <Button size="sm" variant="primary" onClick={(event) => {
                    event.stopPropagation()
                    setSelected(visit.id)
                  }}>{showWard ? 'Open ward chart' : visit.clinical?.consultation ? 'View consultation' : 'Clerk patient'}</Button>,
                }] : []),
                ...(clinicalWorkspace && !showWard ? [{
                  key: 'nursing', header: 'Nursing handover',
                  render: (visit) => visit.clinical?.triage ? <div><div className="cell-strong">{vitalsSummary(visit.vitals)}</div>
                    <div className="cell-sub">{visit.clinical.triage.author} · {relativeTime(visit.clinical.triage.at)}</div></div>
                    : <span className="cell-sub">No vitals yet</span>,
                }] : []),
                showWard
                  ? { key: 'placement', header: 'Placement', render: (visit) => [visit.admission?.ward, visit.admission?.bed].filter(Boolean).join(' · ') || 'Placement pending' }
                  : { key: 'department', header: 'Department', render: (visit) => visit.route?.emergency ? <Pill tone="critical">Emergency</Pill> : [visit.route?.department, visit.route?.unit].filter(Boolean).join(' / ') || 'Not assigned' },
                { key: 'status', header: 'Status', render: (visit) => <Pill tone={visit.status === 'with_doctor' ? 'active' : 'pending'}>{clinicalWorkspace ? !showWard && visit.clinical?.consultation ? 'Completed' : (showWard ? visit.clinical?.roundDraft : visit.clinical?.draft) ? 'Draft in progress' :
                    showWard && visit.clinical?.rounds?.length ? 'Round signed' : !showWard && visit.clinical?.triage ? 'Ready for doctor' : 'Ready for review' : visit.status.replace(/_/g, ' ')}</Pill> },
                { key: 'opened', header: showWard ? 'Admitted' : 'Waiting', render: (visit) => relativeTime(showWard ? visit.admission?.admittedAt || visit.openedAt : visit.openedAt) },
                ...(clinicalWorkspace ? [{
                  key: 'diagnostics', header: 'Diagnostics',
                  render: (visit) => <Button size="sm" variant="secondary" onClick={(event) => {
                    event.stopPropagation()
                    setDiagnosticVisit(visit)
                  }}>{(diagnostics || []).filter((order) => order.visitId === visit.id && order.releases.length).length || ''} Diagnostics</Button>,
                }] : []),
                ...(clinicalWorkspace ? [{
                  key: 'record', header: 'Record',
                  render: (visit) => patientById.has(visit.patientId) && <Button size="sm" variant="quiet" onClick={(event) => {
                    event.stopPropagation()
                    setPatient(patientById.get(visit.patientId))
                  }}>Patient record</Button>,
                }] : showWard && user.roles?.includes(ROLE.DOCTOR) ? [{
                  key: 'open-ward', header: 'Ward chart',
                  render: (visit) => isAssigned(visit, user) && <Button size="sm" variant="secondary" onClick={(event) => {
                    event.stopPropagation()
                    setWardVisit(visit.id)
                  }}>Open ward chart</Button>,
                }] : !showWard && user.roles?.includes(ROLE.DOCTOR) ? [{
                  key: 'prescribe', header: 'Prescription',
                  render: (visit) => isAssigned(visit, user) && patientById.has(visit.patientId) && (
                    <Button size="sm" variant="secondary" onClick={(event) => {
                      event.stopPropagation()
                      setPrescribing(visit)
                    }}>Write prescription</Button>
                  ),
                }] : []),
              ]}
            />
          ) : <EmptyState icon="activity" title={showWard ? "No assigned admissions" : "No patients in your consultation queue"} hint="Assigned visits appear here when they are routed to you." />}
        </Card>

        <Card>
          <CardHead title="Prescriptions sent to pharmacy">
            <Link className="btn btn-quiet btn-sm" to={`/${user.hospitalSlug}/queue`}>Review queue</Link>
          </CardHead>
          {mine.length ? mine.slice(0, 6).map((item) => (
            <div key={item.id} className="row-line">
              <span className="grow"><span className="r-title">{item.patientName}</span><span className="r-sub">{item.lines?.length || 0} drug lines · {item.status}</span></span>
              <Pill tone={item.status === 'complete' ? 'active' : 'pending'}>{item.status}</Pill>
            </div>
          )) : <EmptyState icon="pill" title="No prescriptions yet" hint="Clinical prescriptions will be listed here when the doctor workflow is connected." />}
        </Card>
      </div>

      <StatRow cols={3}>
        <StatCard label="Patients to review" value={clinicalWorkspace ? worklist.length : queue.length} delta="assigned or waiting with doctor" tone={queue.length ? 'warn' : 'ok'} />
        <StatCard label="Prescriptions sent" value={mine.length} delta="visible to pharmacy" tone="info" />
        <StatCard label="Doctors on the team" value={doctors.length} delta="registered clinical staff" />
      </StatRow>

      {(!clinicalWorkspace || config.doctorTeamLink) && <div className="grid grid-2 mt-3">
        <Card>
          <CardHead title="Doctor communication" />
          <p className="text-muted">Connect with the doctor team using the hospital’s shared group link.</p>
          {config.doctorTeamLink
            ? <a className="btn btn-primary" href={config.doctorTeamLink} target="_blank" rel="noopener noreferrer">Open doctor team chat</a>
            : <p className="text-muted">The doctor team link has not been added yet. A hospital administrator can add it under Settings → Workplace.</p>}
        </Card>
        <Card>
          <CardHead title="Leave management" />
          <p className="text-muted">Leave requests will be recorded against the staff account and routed to hospital administration for approval.</p>
          <Button variant="quiet" disabled>Leave request module not configured</Button>
        </Card>
      </div>}

      {clinicalWorkspace && diagnosticVisit && (
        <Card className="mt-3">
          <CardHead title={`Diagnostics · ${diagnosticVisit.patientName}`}>
            <Button variant="quiet" onClick={() => setDiagnosticVisit(null)}>Close Diagnostics</Button>
          </CardHead>
          {user.roles.includes(ROLE.DOCTOR) && isAssigned(diagnosticVisit, user) && (
            <DiagnosticOrderForm key={diagnosticVisit.id} visit={diagnosticVisit} onCreated={() => {
              setDiagnosticVisit(null)
              toast.success('Order sent to Diagnostics')
            }} />
          )}
          {(diagnostics || []).filter((order) => order.visitId === diagnosticVisit.id).map((order) => (
            <div key={order.id}>
              <p>{order.service.name} · {order.releases.length ? 'Report available' : 'Awaiting released report'}</p>
              <ReleasedDiagnostic order={order} hospital={user.hospitalName} />
            </div>
          ))}
        </Card>
      )}
      {prescribing && patientById.has(prescribing.patientId) && (
        <ConsultationPrescription visit={prescribing} patient={patientById.get(prescribing.patientId)}
          onClose={() => setPrescribing(null)} onSent={() => {
            setPrescribing(null)
            toast.success('Prescription sent to pharmacy')
          }} />
      )}
      {patient && <PatientRecord patient={patient} onClose={() => setPatient(null)} />}
    </>
  )
}

