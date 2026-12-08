import { DiagnosticOrderForm, ReleasedDiagnostic } from '@/features/diagnostics/DiagnosticsPage'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { ROLE } from '@/auth/roles'
import { usePageHeader, Card, CardHead, StatRow, StatCard, DataTable, Pill, Button, EmptyState, useToast } from '@/components'
import { relativeTime } from '@/lib/format'
import ConsultationPrescription from './ConsultationPrescription'
import PatientRecord from '@/features/reception/PatientRecord'
import { useHospital } from '@/hooks/useHospital'

function isAssigned(visit, user) {
  if (visit.route?.doctorId) return visit.route.doctorId === user?.userId
  return visit.route?.doctor ? visit.route.doctor === user?.name : visit.status === 'with_doctor'
}

function assignedToDoctor(visit, user, admin) {
  const pendingEmergency = visit.emergencyHandoff && !visit.emergencyHandoff.acknowledgedAt
  return visit.status !== 'closed' && (admin || pendingEmergency || isAssigned(visit, user))
}

export default function DoctorPage() {
  const { user } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const [diagnosticVisit, setDiagnosticVisit] = useState(null)
  const { data: diagnostics } = useLiveQuery(() => repo.list('diagnostic_orders'), [repo])
  const [prescribing, setPrescribing] = useState(null)
  const { config } = useHospital()
  const [showWard, setShowWard] = useState(false)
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
  const worklist = queue.filter((visit) => (visit.type === 'inpatient') === showWard)
  const doctorIds = new Set((staffRoles || []).filter((link) => link.role === ROLE.DOCTOR).map((link) => link.staffId))
  const doctors = (staff || []).filter((member) => member.active !== false && doctorIds.has(member.id))

  usePageHeader(
    { title: 'Doctor workspace', subtitle: `${user?.hospitalName || 'Hospital'} · clinical work at a glance` },
    [user?.hospitalName],
  )

  if (!isAdmin && !user?.roles?.includes(ROLE.DOCTOR)) {
    return <EmptyState icon="activity" title="Doctor workspace access required" />
  }

  return (
    <>
      <StatRow cols={3}>
        <StatCard label="Patients to review" value={queue.length} delta="assigned or waiting with doctor" tone={queue.length ? 'warn' : 'ok'} />
        <StatCard label="Prescriptions sent" value={mine.length} delta="visible to pharmacy" tone="info" />
        <StatCard label="Doctors on the team" value={doctors.length} delta="registered clinical staff" />
      </StatRow>

      <div className="grid grid-2 mt-3">
        <Card>
          <CardHead title={showWard ? "Current admissions" : "Consultation queue"}>
            <Link className="btn btn-quiet btn-sm" to={`/${user.hospitalSlug}/queue${showWard ? "?view=admissions" : ""}`}>Open queue</Link>
          </CardHead>
          <div className="mb-2">
            <Button variant={showWard ? 'quiet' : 'primary'} aria-pressed={!showWard} onClick={() => setShowWard(false)}>Consultations</Button>
            <Button variant={showWard ? 'primary' : 'quiet'} aria-pressed={showWard} onClick={() => setShowWard(true)}>Ward</Button>
          </div>
          {worklist.length ? (
            <DataTable
              rows={worklist}
              onRowClick={(visit) => setPatient(patientById.get(visit.patientId) || null)}
              columns={[
                { key: 'patient', header: 'Patient', render: (visit) => <div><div className="cell-strong">{visit.patientName}</div><div className="cell-sub">{visit.dibiaId}</div></div> },
                showWard
                  ? { key: 'placement', header: 'Placement', render: (visit) => [visit.admission?.ward, visit.admission?.bed].filter(Boolean).join(' · ') || 'Placement pending' }
                  : { key: 'department', header: 'Department', render: (visit) => visit.route?.emergency ? <Pill tone="critical">Emergency</Pill> : [visit.route?.department, visit.route?.unit].filter(Boolean).join(' / ') || 'Not assigned' },
                { key: 'status', header: 'Status', render: (visit) => <Pill tone={visit.status === 'with_doctor' ? 'active' : 'pending'}>{visit.status.replace(/_/g, ' ')}</Pill> },
                { key: 'opened', header: showWard ? 'Admitted' : 'Waiting', render: (visit) => relativeTime(showWard ? visit.admission?.admittedAt || visit.openedAt : visit.openedAt) },
                ...(user.hospitalId === 'hosp_demo' ? [{
                  key: 'diagnostics', header: 'Diagnostics',
                  render: (visit) => <Button size="sm" variant="secondary" onClick={(event) => {
                    event.stopPropagation()
                    setDiagnosticVisit(visit)
                  }}>{(diagnostics || []).filter((order) => order.visitId === visit.id && order.releases.length).length || ''} Diagnostics</Button>,
                }] : []),
                ...(!showWard && user.roles?.includes(ROLE.DOCTOR) ? [{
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

      <div className="grid grid-2 mt-3">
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
      </div>

      {user.hospitalId === 'hosp_demo' && diagnosticVisit && (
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

