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
import mod from '../src/departments/d34.js'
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
test('shift conflicts, named replacement and individual clock-in', () => {
  const f = {
    date: '2026-12-22',
    start: '08:00',
    end: '16:00',
    staffId: 'A',
    unit: 'Ward',
    duty: 'Nurse',
  }
  const r = act(null, 'Schedule', f, admin)
  assert.throws(() => act(null, 'Schedule', f, admin, 'lead', [r]))
  const pending = act(r, 'Request leave', { leaveType: 'Annual' }, nurse, 'A')
  const cover = act(
    pending,
    'Approve with cover',
    { replacement: 'B', skillsConfirmed: 'Verified' },
    manager,
  )
  assert.throws(() => act(cover, 'Clock in', {}, nurse, 'A'))
  assert.equal(act(cover, 'Clock in', {}, nurse, 'B').status, 'present')
})
