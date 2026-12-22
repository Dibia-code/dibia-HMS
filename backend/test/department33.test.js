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
import mod from '../src/departments/d33.js'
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
test('monthly correction replaces the cell and preserves audit, surveillance stays separate', () => {
  let r = act(
    null,
    'Open reporting period',
    { periodStart: '2026-12-01', formVersion: 'Test', organisationUnit: 'U1' },
    admin,
  )
  assert.throws(() =>
    act(r, 'Reconcile return', { checkedAgainst: 'register' }, admin),
  )
  for (const count of ['5', '4'])
    r = act(
      r,
      'Enter indicator',
      { indicator: 'OPD', count, source: 'register' },
      admin,
    )
  assert.equal(r.data.totals.OPD, 4)
  assert.equal(r.history.length, 3)
  assert.equal(
    act(
      null,
      'Flag surveillance case',
      {
        codedCase: 'C1',
        diseaseCode: 'F1',
        onset: '2026-12-21',
        reportingOfficer: 'staff',
      },
      doctor,
    ).status,
    'urgent',
  )
})
