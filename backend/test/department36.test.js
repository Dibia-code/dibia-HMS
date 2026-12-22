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
import mod from '../src/departments/d36.js'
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
test('conflicted review rejected and only assigned reviewer can record finding', () => {
  const r = act(
    null,
    'Open case',
    {
      type: 'Incident',
      severity: 'Immediate',
      subjectStaffCode: 'S',
      facts: 'sample',
      immediateAction: 'escalated',
    },
    admin,
  )
  assert.equal(r.status, 'urgent')
  const f = { reviewerId: 'S', deadline: '2026-12-24', escalation: 'lead' }
  assert.throws(() => act(r, 'Assign reviewer', f, admin))
  const assigned = act(r, 'Assign reviewer', { ...f, reviewerId: 'R' }, admin)
  assert.throws(() =>
    act(
      assigned,
      'Record finding',
      { finding: 'sample', correctiveAction: 'follow up' },
      manager,
    ),
  )
})
