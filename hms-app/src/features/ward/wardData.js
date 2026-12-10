import { getDB } from '@/data/db'
import { buildCoverKinds, chartEvent, isCurrentAdmission, wardAccess, wardChart } from '../../../../backend/src/ward-chart.js'

const demoNurse = 'st_h_nurse'
const demoVisit = 'vi_clinical_ward'
const demoOrder = '281dac39-79bc-4b9e-97b1-91244ed5b07b'
const demoDay = 86400000
// Demo roster. Amina and Ifeoma have verified RN licences; Chinyere is a CHEW (nursing support).
const demoStaff = [
  { id: demoNurse, name: 'Nurse Amina Bello', roles: ['nurse'], verified: true },
  { id: 'st_h_nurse_relief', name: 'Nurse Ifeoma Eze', roles: ['nurse'], verified: true },
  { id: 'st_h_chew', name: 'Chinyere Okonkwo (CHEW)', roles: ['nurse'], verified: false },
  { id: 'st_h_doctor', name: 'Dr. Okafor', roles: ['doctor'], verified: false },
  { id: 'st_h_doctor_bassey', name: 'Dr. Bassey', roles: ['doctor'], verified: false },
]

// Demo Hospital runs the same ward-chart rules as the backend (backend/src/ward-chart.js), on
// every current admission in this browser. Zainab Sule's seeded chart keeps its sample orders.
// Other admissions start with the ward lead from Ward settings on duty for 24 hours; a ward with
// no lead starts with a coverage gap, which the duty desk, doctor or admin must escalate.
function seedEvents(visit, wards) {
  const enteredAt = visit.admission?.admittedAt || visit.openedAt
  const seedAt = Date.parse(enteredAt)
  if (visit.id !== demoVisit) {
    const ward = wards.find((item) => item.name?.toLowerCase() === String(visit.admission?.ward || '').trim().toLowerCase())
    const lead = demoStaff.find((person) => person.id === ward?.leadId)
    return lead ? [{ id: 'demo-duty-' + visit.id, kind: 'duty', ward: visit.admission.ward, author: 'Ward lead roster',
      staffId: lead.id, start: enteredAt, enteredAt, end: new Date(seedAt + demoDay).toISOString() }] : []
  }
  return [
    { id: 'demo-duty', kind: 'duty', ward: 'Medical Ward', author: 'Demo duty lead', staffId: demoNurse,
      start: visit.openedAt, enteredAt: visit.openedAt, end: new Date(Date.parse(visit.openedAt) + demoDay).toISOString() },
    { id: demoOrder, kind: 'order', mode: 'scheduled', author: 'Dr. Okafor', medicine: 'Sample medicine A',
      dose: '1 sample tablet', route: 'Oral', source: 'hospital', enteredAt: visit.openedAt, earlyMinutes: 10, dueMinutes: 15,
      times: [-25, 0, 60, 480].map((offset) => new Date(Date.parse(visit.openedAt) + offset * 60000).toISOString()) },
    { id: 'demo-prn', kind: 'order', mode: 'prn', author: 'Dr. Okafor', medicine: 'Sample medicine B', dose: '1 sample tablet',
      route: 'Oral', source: 'hospital', enteredAt: visit.openedAt, indication: 'As specified in the fictional care plan', interval: 240, maxDoses: 3 },
  ]
}

function demoScope(visit, user, wards, policy) {
  const actor = {
    id: user.userId, name: user.name, roles: user.roles, branchId: visit.branchId,
    manager: user.userId === 'st_h_admin', desk: user.permGrants?.includes('ward.support') && !user.permDenies?.includes('ward.support'),
  }
  return { now: Date.now(), actor, visit, events: [...seedEvents(visit, wards), ...(visit.demoWardEvents || [])],
    coverKinds: buildCoverKinds(demoStaff, policy), medicationEnabled: true }
}

async function demoRequest(user, path, body) {
  const db = await getDB()
  const tx = db.transaction(['visits', 'patients', 'hospitals'], body ? 'readwrite' : 'readonly')
  const hospital = await tx.objectStore('hospitals').get('hosp_demo')
  const wards = hospital?.wards || []
  const policy = hospital?.wardCover === 'rn_only' ? 'rn_only' : 'flexible'
  const cover = buildCoverKinds(demoStaff, policy)
  // Responsible doctor: the routed doctor, else the doctor who signed the admitting consultation.
  const withAllergies = async (visit) => {
    const patient = await tx.objectStore('patients').get(visit.patientId)
    return { ...visit, clinicianId: visit.route?.doctorId || visit.clinicianId || visit.clinical?.consultation?.authorId,
      allergies: patient?.allergies, sex: patient?.sex }
  }
  if (body) {
    const visitId = decodeURIComponent(path.match(/^\/([^/]+)\/events$/)?.[1] || '')
    const visit = visitId && await tx.objectStore('visits').get(visitId)
    if (!visit || visit.hospitalId !== 'hosp_demo' || !isCurrentAdmission(visit)) throw new Error('Demo admission is unavailable.')
    const scope = demoScope(await withAllergies(visit), user, wards, policy)
    const event = chartEvent({ ...scope, request: body })
    if (!scope.events.includes(event)) await tx.objectStore('visits').put({ ...visit, demoWardEvents: [...(visit.demoWardEvents || []), event] })
    await tx.done
    return { ok: true }
  }
  const doctorVisit = path.startsWith('?visit=') ? decodeURIComponent(path.slice(7)) : null
  const visits = (await tx.objectStore('visits').index('by_hospital').getAll('hosp_demo'))
    .filter((visit) => isCurrentAdmission(visit) && (!doctorVisit || visit.id === doctorVisit))
    .sort((a, b) => String(a.admission.admittedAt).localeCompare(String(b.admission.admittedAt)))
  const charts = []
  for (const visit of visits) {
    const scope = demoScope(await withAllergies(visit), user, wards, policy)
    const access = wardAccess(scope)
    const allowed = doctorVisit ? access.doctor : access.nurse || access.incoming || access.desk || access.manager || access.canTakeDuty
    if (allowed) charts.push(wardChart(scope.visit, scope.events, access))
  }
  await tx.done
  return {
    charts, serverTime: new Date().toISOString(), medicationEnabled: true, patientSupplyEnabled: true,
    manager: false, wardCover: policy,
    eligible: demoStaff.filter((person) => cover.has(person.id))
      .map(({ id, name }) => ({ id, name, verified: true, coverKind: cover.get(id) })),
  }
}

export async function requestWard(remote, user, path = '', body) {
  if (user.hospitalId === 'hosp_demo') return demoRequest(user, path, body)
  if (!remote.configured) throw new Error('Reconnect and sign in to load the ward chart.')
  const response = await remote.request(remote.baseUrl + '/ward' + path, {
    method: body ? 'POST' : 'GET',
    credentials: 'include',
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
    cache: 'no-store',
  })
  const result = await response.json().catch(() => ({}))
  if (!response.ok || (body && !result.ok) || (!body && !Array.isArray(result.charts))) {
    const error = new Error(result.message || 'Ward service unavailable. Check the chart before retrying.')
    error.status = response.ok ? 503 : response.status
    throw error
  }
  return result
}
