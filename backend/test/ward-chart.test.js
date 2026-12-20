import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { activeOrders, chartEvent, wardAccess, wardChart } from '../src/ward-chart.js'
import { deliverWardReminders, doseState, dueReminderKeys, watInput } from '../../hms-app/src/features/ward/wardTiming.js'

const at = (minute) => new Date(Date.UTC(2026, 11, 8, 8, minute)).toISOString()
const visit = {
  id: 'admission', type: 'inpatient', status: 'admitted', branchId: 'branch',
  route: { doctorId: 'doctor' }, admission: { ward: 'Medical', admittedAt: at(0) },
}
const doctor = { id: 'doctor', name: 'Dr A', branchId: 'branch', roles: ['doctor'] }
const nurse = { id: 'nurse', name: 'RN A', branchId: 'branch', roles: ['nurse'] }
const nextNurse = { ...nurse, id: 'next', name: 'RN B' }
const clerk = { id: 'desk', name: 'Desk A', branchId: 'branch', roles: [], desk: true }
const initialDuty = { id: randomUUID(), kind: 'duty', staffId: nurse.id, ward: 'Medical', start: at(0), end: at(60) }
const defaultOrder = {
  kind: 'order', mode: 'scheduled', medicine: 'Example', dose: '1 unit', route: 'Oral',
  times: [at(20), at(50)], earlyMinutes: '5', dueMinutes: '5', source: 'hospital',
}

function setup() {
  const scope = {
    visit, events: [initialDuty], now: Date.parse(at(10)), medicationEnabled: true,
    eligibleIds: new Set([nurse.id, nextNurse.id]),
  }
  function write(actor, fields, minute = 10) {
    const request = { id: randomUUID(), ...fields }
    const event = chartEvent({ ...scope, actor, request, now: Date.parse(at(minute)) })
    if (!scope.events.includes(event)) scope.events.push(event)
    return event
  }
  const access = (actor, minute, changes) => wardAccess({ ...scope, now: Date.parse(at(minute)), actor, ...changes })
  return { scope, write, access }
}

test('scheduled outcomes are unique, and an interrupted save can be retried unchanged', () => {
  const { write, scope } = setup()
  const order = write(doctor, defaultOrder)
  const request = { id: randomUUID(), kind: 'administration', orderId: order.id, outcome: 'given', dueAt: at(20), actualAt: at(21) }
  const first = write(nurse, request, 23)
  assert.equal(write(nurse, request, 24), first)
  assert.equal(first.actualAt, at(21))
  assert.equal(first.enteredAt, at(23))
  assert.equal(first.author, nurse.name)
  assert.equal(scope.events.filter((event) => event.kind === 'administration').length, 1)
  assert.throws(() => write(nurse, { ...request, id: randomUUID() }, 24), { status: 409 })
  assert.throws(() => write(clerk, { ...request, id: randomUUID() }, 24), { status: 403 })
  assert.equal(doseState(order, at(20), first, Date.parse(at(26))), 'given')
  assert.equal(doseState({ ...order, state: 'active' }, at(50), null, Date.parse(at(56))), 'overdue')
  assert.equal(watInput(Date.parse(at(20))), '2026-12-08T09:20')
})

test('handover requires acceptance and does not extend expired or unverified coverage', () => {
  const { write, access, scope } = setup()
  const offer = write(nurse, { kind: 'offer', staffId: nextNurse.id, start: at(55), end: at(120), note: 'Review open medication round' })
  assert.equal(access(nurse, 54).nurse, true)
  assert.equal(access(nextNurse, 54).incoming, false)
  assert.equal(access(nextNurse, 55).incoming, true)
  assert.equal(access(nextNurse, 55).nurse, false)
  assert.equal(access(clerk, 60).covered, false)
  const escalation = write(clerk, { kind: 'escalation', note: 'Duty lead contacted' }, 61)
  assert.equal(escalation.author, clerk.name)
  write(nextNurse, { kind: 'duty', offerId: offer.id }, 62)
  assert.equal(access(nurse, 62).nurse, false)
  assert.equal(access(nextNurse, 62).nurse, true)
  assert.equal(access(nextNurse, 62, { eligibleIds: new Set() }).nurse, false)
  assert.equal(access(nextNurse, 62, { visit: { ...visit, admission: { ...visit.admission, ward: 'Surgery' } } }).nurse, false)
  write(doctor, defaultOrder, 10)
  const chart = wardChart(visit, scope.events, access(clerk, 62))
  assert.ok(!chart.events.some((event) => event.kind === 'order'))
  assert.throws(() => write(nurse, { kind: 'observation', values: 'Pulse 76 bpm', actualAt: at(62) }, 63), { status: 403 })
  assert.throws(() => write(nextNurse, { kind: 'observation', values: 'Pulse 76 bpm', actualAt: at(61) }, 63), /confirmed duty/)
  assert.equal(write(nextNurse, { kind: 'observation', values: 'Pulse 76 bpm', actualAt: at(62) }, 63).actualAt, at(62))
})

test('patient supply needs verified reconciliation and PRN limits cover duplicate/backdated entries', () => {
  const { write } = setup()
  assert.throws(() => write(doctor, { ...defaultOrder, source: 'patient' }), /reconciliation/)
  const reconciliation = write(nurse, { kind: 'reconciliation', medicine: 'Example', note: 'Verified pack', actualAt: at(10), verifiedSupply: true })
  const order = write(doctor, { ...defaultOrder, mode: 'prn', source: 'patient', reconciliationId: reconciliation.id,
    indication: 'Test indication', interval: '15', maxDoses: '1' })
  const dose = { kind: 'administration', orderId: order.id, outcome: 'given', note: 'Indication reviewed' }
  write(nurse, { ...dose, actualAt: at(30) }, 33)
  assert.throws(() => write(nurse, { ...dose, actualAt: at(30) }, 35), /minimum interval/)
  assert.throws(() => write(nurse, { ...dose, actualAt: at(12) }, 35), /maximum doses/)
})

test('reminders are deduplicated and follow confirmed patient reassignment', async () => {
  const { write, scope, access } = setup()
  const order = write(doctor, defaultOrder)
  const storageData = new Map()
  const storage = { getItem: (key) => storageData.get(key), setItem: (key, value) => storageData.set(key, value) }
  let shown = 0
  const reminders = (actor, minute) => dueReminderKeys([wardChart(visit, scope.events, access(actor, minute))], activeOrders, Date.parse(at(minute)))
  const now = Date.parse(at(20))
  const first = reminders(nurse, 20)
  assert.deepEqual(first, [order.id + '/' + at(20)])
  assert.deepEqual(reminders(nextNurse, 20), [])
  const payload = { storage, key: 'nurse-session', ids: first, now, show: async () => { shown++ } }
  await assert.rejects(deliverWardReminders({ ...payload, show: async () => { throw new Error('Connection interrupted') } }))
  await deliverWardReminders(payload)
  await deliverWardReminders(payload)
  assert.equal(shown, 1)
  const offer = write(nurse, { kind: 'offer', staffId: nextNurse.id, start: at(25), end: at(90), note: 'Check the round' }, 23)
  write(nextNurse, { kind: 'duty', offerId: offer.id }, 26)
  assert.deepEqual(reminders(nurse, 26), [])
  assert.deepEqual(reminders(nextNurse, 26), first)
})

test('ward rounds: another doctor at the branch can review a current admission, but not after discharge', () => {
  const { write, access } = setup()
  const roundDoctor = { id: 'doctor2', name: 'Dr B', branchId: 'branch', roles: ['doctor'] }
  assert.equal(access(roundDoctor, 10).doctor, true)
  const order = write(roundDoctor, defaultOrder)
  assert.equal(order.author, 'Dr B')
  assert.equal(access({ ...roundDoctor, branchId: 'other' }, 10).doctor, false)
  const discharged = { ...visit, admission: { ...visit.admission, dischargedAt: at(30) } }
  assert.equal(access(roundDoctor, 40, { visit: discharged }).doctor, false)
  assert.equal(access(doctor, 40, { visit: discharged }).doctor, true)
})

test('nursing notes are signed by the nurse on duty, need a category, and stay clinical', () => {
  const { write, access, scope } = setup()
  const note = write(nurse, { kind: 'nursing-note', category: 'Care given', note: 'Bed bath given, pressure areas intact', actualAt: at(8) }, 10)
  assert.equal(note.author, nurse.name)
  assert.equal(note.category, 'Care given')
  assert.throws(() => write(nurse, { kind: 'nursing-note', category: 'Gossip', note: 'x', actualAt: at(9) }, 10), /Choose what the note is about/)
  assert.throws(() => write(clerk, { kind: 'nursing-note', category: 'Other', note: 'x', actualAt: at(9) }, 10), { status: 403 })
  assert.ok(write(nurse, { kind: 'addendum', targetId: note.id, note: 'Time corrected' }, 11))
  assert.ok(!wardChart(visit, scope.events, access(clerk, 12)).events.some((event) => event.kind === 'nursing-note'))
})

test('structured vitals, assessment, care plan and partograph entries are validated', () => {
  const { write,scope } = setup()
  scope.visit={...visit,pregnant:true}
  const obs = write(nurse, { kind: 'observation', vitals: { temperature: '37.8', pulse: 104, systolic: 200, diastolic: 120, oxygen: 96 }, actualAt: at(8) }, 10)
  assert.equal(obs.vitals.systolic, 200)
  assert.match(obs.values, /BP 200\/120/)
  assert.throws(() => write(nurse, { kind: 'observation', vitals: { pulse: 900 }, actualAt: at(9) }, 10), /pulse/)
  assert.ok(write(nurse, { kind: 'assessment', sections: { arrival: 'Conscious', skin: 'Pale' }, actualAt: at(9) }, 10).sections.skin)
  assert.throws(() => write(nurse, { kind: 'assessment', sections: {}, actualAt: at(9) }, 10), /admission assessment/)
  assert.ok(write(nurse, { kind: 'care-plan', diagnosis: 'Impaired tissue perfusion', objectives: 'BP below 160/100 in 48 h', orders: 'Check BP 4-hourly', actualAt: at(9) }, 10))
  assert.equal(write(doctor, { kind: 'partograph', reading: { cervix: 5, fhr: 140 }, actualAt: at(9) }, 10).reading.cervix, 5)
  assert.throws(() => write(nurse, { kind: 'partograph', reading: { cervix: 12 }, actualAt: at(9) }, 10), /cervix/)
  // WHO Labour Care Guide codes and the method fixed at the start of labour.
  const lcg = write(doctor, { kind: 'partograph', reading: { cervix: 6, companion: 'Y', posture: 'SP', fhrDecel: 'L', plan: 'Left lateral, review' }, start: { method: 'lcg', gravida: 2, para: 1 }, actualAt: at(9) }, 10)
  assert.equal(lcg.start.method, 'lcg')
  assert.equal(lcg.reading.posture, 'SP')
  assert.throws(() => write(nurse, { kind: 'partograph', reading: { companion: 'maybe' }, actualAt: at(9) }, 10), /companion/)
})

test('partograph requires pregnancy on the current record',()=>{
 const {write}=setup()
 assert.throws(()=>write(doctor,{kind:'partograph',reading:{fhr:140},actualAt:at(9)}),/pregnancy/)
})
