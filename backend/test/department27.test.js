import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  transition,
  admin,
  doctor,
  nurse,
  lab,
  manager,
} from '../src/departments/core.js'
import mod from '../src/departments/d27.js'
const now = Date.UTC(2026, 11, 22, 8)
function act(
  record,
  op,
  fields,
  role,
  id = 'actor1',
  others = [],
  time = now,
  level = 'consultant',
) {
  return transition(
    mod,
    record,
    { op, fields, version: record?.version || 0, ref: 'UNIT01' },
    { roles: [role], id, level },
    time,
    others,
  )
}
const unit = act(
  null,
  'Receive unit',
  {
    donorCode: 'D7',
    donation: 'D7A',
    collection: '2026-12-21',
    component: 'Red cells',
    group: 'B+',
    location: 'F1',
    expiry: '2026-12-30',
  },
  lab,
)
const clear = act(
  unit,
  'Screen',
  { screen: 'Clear', report: 'R1', storage: 'Cleared' },
  lab,
)
const request = { patient: 'P1', indication: 'fixture' }
const requested = act(clear, 'Request', request, doctor)
const reserved = act(
  requested,
  'Reserve',
  { specimen: 'A2', crossmatch: 'Compatible', evidence: 'E1' },
  lab,
)
const scan = { barcode: 'UNIT01', patient: 'P1' }
test('screen, crossmatch, patient, expiry and senior restrictions', () => {
  for (const row of [
    unit,
    act(
      unit,
      'Screen',
      { screen: 'Reactive', report: 'R1', storage: 'Cleared' },
      lab,
    ),
  ])
    assert.throws(() => act(row, 'Request', request, doctor))
  assert.throws(() =>
    act(
      reserved,
      'Emergency approval',
      { reason: 'urgent' },
      doctor,
      'junior',
      [],
      now,
      'house_officer',
    ),
  )
  assert.throws(() =>
    act(reserved, 'Check issue', scan, lab, 'a', [], now + 10 * 86400000),
  )
  assert.throws(() =>
    act(reserved, 'Check issue', { ...scan, patient: 'P2' }, lab),
  )
  const bad = act(
    requested,
    'Reserve',
    { specimen: 'A2', crossmatch: 'Incompatible', evidence: 'E1' },
    lab,
  )
  assert.throws(() => act(bad, 'Check issue', scan, lab))
})
test('independent issue and bedside checks retain trace', () => {
  const issue = act(reserved, 'Check issue', scan, lab)
  assert.throws(() => act(issue, 'Confirm issue', scan, nurse))
  const out = act(issue, 'Confirm issue', scan, nurse, 'other')
  const bed = act(out, 'Scan bedside', scan, nurse)
  assert.throws(() => act(bed, 'Confirm bedside', scan, doctor))
  const end = act(bed, 'Confirm bedside', scan, doctor, 'other')
  assert.equal(end.data.donorCode, 'D7')
  assert.equal(
    act(
      end,
      'Report reaction',
      { reaction: 'fixture', escalatedTo: 'doctor' },
      nurse,
    ).status,
    'critical',
  )
})
