import { getDB } from '@/data/db'
import { chartEvent, isCurrentAdmission, wardAccess, wardChart } from '../../../../backend/src/ward-chart.js'

const demoNurse = 'st_h_nurse'
const demoVisit = 'vi_clinical_ward'
const demoOrder = '281dac39-79bc-4b9e-97b1-91244ed5b07b'
const demoDay = 86400000
const demoStaff = [
  { id: demoNurse, name: 'Nurse Amina Bello', verified: true },
  { id: 'st_h_nurse_relief', name: 'Nurse Ifeoma Eze', verified: true },
]

function demoScope(visit, user) {
  const now = Date.now()
  const actor = {
    id: user.userId, name: user.name, roles: user.roles, branchId: visit.branchId,
    manager: user.userId === 'st_h_admin', desk: user.permGrants?.includes('ward.support') && !user.permDenies?.includes('ward.support'),
  }
  const seedAt = Date.parse(visit.openedAt)
  const enteredAt = visit.openedAt
  const seed = [
    { id: 'demo-duty', kind: 'duty', ward: 'Medical Ward', author: 'Demo duty lead', staffId: demoNurse,
      start: enteredAt, enteredAt, end: new Date(seedAt + demoDay).toISOString() },
    { id: demoOrder, kind: 'order', mode: 'scheduled', author: 'Dr. Okafor', medicine: 'Sample medicine A',
      dose: '1 sample tablet', route: 'Oral', source: 'hospital', enteredAt, earlyMinutes: 10, dueMinutes: 15,
      times: [-25, 0, 60, 480].map((offset) => new Date(seedAt + offset * 60000).toISOString()) },
    { id: 'demo-prn', kind: 'order', mode: 'prn', author: 'Dr. Okafor', medicine: 'Sample medicine B', dose: '1 sample tablet',
      route: 'Oral', source: 'hospital', enteredAt, indication: 'As specified in the fictional care plan', interval: 240, maxDoses: 3 },
  ]
  return { now, actor, visit, events: [...seed, ...(visit.demoWardEvents || [])],
    eligibleIds: new Set(demoStaff.map(({ id }) => id)), medicationEnabled: true }
}

async function demoRequest(user, path, body) {
  const db = await getDB()
  const tx = db.transaction(['visits', 'patients'], body ? 'readwrite' : 'readonly')
  const visit = await tx.objectStore('visits').get(demoVisit)
  if (!visit || visit.hospitalId !== 'hosp_demo') throw new Error('Demo admission is unavailable.')
  const patient = await tx.objectStore('patients').get(visit.patientId)
  const scope = demoScope({ ...visit, allergies: patient?.allergies }, user)
  if (body) {
    if (path !== '/' + demoVisit + '/events') throw new Error('Demo admission is unavailable.')
    const event = chartEvent({ ...scope, request: body })
    if (!scope.events.includes(event)) await tx.objectStore('visits').put({ ...visit, demoWardEvents: [...(visit.demoWardEvents || []), event] })
    await tx.done
    return { ok: true }
  }
  await tx.done
  const access = wardAccess(scope)
  const doctorRequest = path.startsWith('?visit=')
  const allowed = doctorRequest ? path === '?visit=' + demoVisit && access.doctor :
    isCurrentAdmission(visit) && (access.nurse || access.incoming || access.desk || access.manager)
  return {
    charts: allowed ? [wardChart(visit, scope.events, access)] : [],
    serverTime: new Date(scope.now).toISOString(), medicationEnabled: true, patientSupplyEnabled: true,
    manager: false, eligible: demoStaff,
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
