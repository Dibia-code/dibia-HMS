import test from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { buildCoverKinds, chartEvent, wardAccess, wardChart } from '../src/ward-chart.js'

// Facilities without a registered nurse: doctors and nursing support (CHEW / auxiliary) cover.
const at = (minute) => new Date(Date.UTC(2026, 11, 8, 8, minute)).toISOString()
const visit = {
  id: 'admission', type: 'inpatient', status: 'admitted', branchId: 'branch',
  route: { doctorId: 'doctor' }, admission: { ward: 'Medical', admittedAt: at(0) },
}
const doctor = { id: 'doctor', name: 'Dr A', branchId: 'branch', roles: ['doctor'] }
const chew = { id: 'chew', name: 'CHEW A', branchId: 'branch', roles: ['nurse'] }
const staff = [{ id: 'doctor', roles: ['doctor'] }, { id: 'chew', roles: ['nurse'], verified: false }]
const order = { kind: 'order', mode: 'prn', medicine: 'Paracetamol 1g', dose: '1g', route: 'Oral', source: 'hospital', indication: 'Fever', interval: 360, maxDoses: 4 }

function ward(policy = 'flexible') {
  const scope = { visit, events: [], now: Date.parse(at(10)), medicationEnabled: true, coverKinds: buildCoverKinds(staff, policy) }
  const write = (actor, fields, minute = 10) => {
    const event = chartEvent({ ...scope, actor, request: { id: randomUUID(), ...fields }, now: Date.parse(at(minute)) })
    if (!scope.events.includes(event)) scope.events.push(event)
    return event
  }
  return { scope, write, access: (actor, minute = 10) => wardAccess({ ...scope, actor, now: Date.parse(at(minute)) }) }
}

test('cover kinds: verified nurses are RNs; doctors and unverified nurses cover only when flexible', () => {
  const people = [...staff, { id: 'rn', roles: ['nurse'], verified: true }]
  assert.deepEqual([...buildCoverKinds(people)], [['doctor', 'doctor'], ['chew', 'support'], ['rn', 'rn']])
  assert.deepEqual([...buildCoverKinds(people, 'rn_only')], [['rn', 'rn']])
})

test('with no RN, the doctor takes ward duty on a coverage gap and gives medicines', () => {
  const { write, access } = ward()
  assert.equal(access(doctor).covered, false)
  assert.equal(access(doctor).canTakeDuty, true)
  const duty = write(doctor, { kind: 'take-duty', end: at(600) })
  assert.equal(duty.kind, 'duty')
  assert.equal(duty.coverKind, 'doctor')
  assert.equal(duty.authorRole, 'Doctor (ward cover)')
  assert.equal(access(doctor, 11).nurse, true)
  assert.equal(access(doctor, 11).covered, true)
  const prn = write(doctor, order, 11)
  const given = write(doctor, { kind: 'administration', orderId: prn.id, outcome: 'given', actualAt: at(12), note: 'Temp 38.9' }, 12)
  assert.equal(given.authorRole, 'Doctor (ward cover)')
})

test('nursing support takes duty only with a named supervisor, and is labelled as such', () => {
  const { write, access, scope } = ward()
  assert.throws(() => write(chew, { kind: 'take-duty', end: at(600) }), /supervising/)
  const duty = write(chew, { kind: 'take-duty', end: at(600), supervisor: 'Dr A' })
  assert.equal(duty.coverKind, 'support')
  assert.equal(duty.supervisor, 'Dr A')
  assert.equal(access(chew, 11).nurse, true)
  const chart = wardChart(visit, scope.events, access(chew, 11))
  assert.equal(chart.access.coverKind, 'support')
  const obs = write(chew, { kind: 'observation', actualAt: at(11), values: 'BP 120/80 mmHg' }, 11)
  assert.equal(obs.authorRole, 'Nursing support')
})

test('RN-only facilities keep the strict rule, and a covered ward cannot be taken over', () => {
  const strict = ward('rn_only')
  assert.equal(strict.access(doctor).canTakeDuty, false)
  assert.throws(() => strict.write(doctor, { kind: 'take-duty', end: at(600) }), /duty and role|assignment/)
  const flexible = ward()
  flexible.write(doctor, { kind: 'take-duty', end: at(600) })
  assert.equal(flexible.access(chew, 20).canTakeDuty, false)
  assert.throws(() => flexible.write(chew, { kind: 'take-duty', end: at(600), supervisor: 'Dr A' }, 20), /assignment|duty and role/)
})

test('a shift taken on a gap must end within 24 hours, and a retried save is idempotent', () => {
  const { write, scope } = ward()
  assert.throws(() => write(doctor, { kind: 'take-duty', end: at(5) }), /within the next 24 hours/)
  const request = { id: randomUUID(), kind: 'take-duty', end: at(600) }
  const first = chartEvent({ ...scope, actor: doctor, request })
  scope.events.push(first)
  assert.equal(chartEvent({ ...scope, actor: doctor, request }), first)
})
