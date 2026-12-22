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
import mod from '../src/departments/d29.js'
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
test('distinct infant, unique linkage and authorised signature', () => {
  const f = {
    mother: 'M1',
    baby: 'B1',
    eventDate: '2026-12-22',
    time: '01:23',
    place: 'Unit',
    birthWeightGrams: '3000',
    attendant: 'Test',
  }
  const b = act(null, 'Register birth', f, nurse)
  assert.throws(() => act(null, 'Register birth', { ...f, baby: 'M1' }, nurse))
  assert.throws(() => act(null, 'Register birth', f, nurse, 'a', [b]))
  const sig = { review: 'Checked', facilityFormVersion: 'v1' }
  assert.throws(() =>
    act(b, 'Sign document', sig, doctor, 'a', [], now, 'student'),
  )
  assert.equal(act(b, 'Sign document', sig, doctor).data.signedBy, 'actor1')
})
