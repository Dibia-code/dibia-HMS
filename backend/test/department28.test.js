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
import mod from '../src/departments/d28.js'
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
test('police hold, daily balance, matching tag and two different signers', () => {
  let r = act(
    null,
    'Receive',
    {
      source: 'Outside',
      identity: 'Unknown',
      arrival: '2026-12-22',
      arrivalTime: '08:00',
      broughtBy: 'Test',
      location: 'A',
      belongings: 'none',
      dailyNaira: '1000',
      hold: 'Police',
    },
    admin,
  )
  r = act(
    r,
    'Verify death documents',
    { certificate: 'C1', deathConfirmation: 'D1' },
    doctor,
  )
  const f = {
    tag: 'UNIT01',
    collector: 'Test',
    identityRef: 'ID',
    authority: 'A1',
  }
  assert.throws(() => act(r, 'Check release', f, admin))
  r = act(
    r,
    'Clear hold',
    { clearanceAuthority: 'Police', clearanceRef: 'R1' },
    admin,
  )
  assert.throws(() => act(r, 'Check release', f, admin))
  r = act(
    r,
    'Record settlement',
    { amount: '1000', receipt: 'TEST1' },
    'cashier',
  )
  r = act(r, 'Check release', f, admin)
  assert.throws(() => act(r, 'Release', f, admin))
  assert.throws(() =>
    act(r, 'Release', f, manager, 'other', [], now + 86400000),
  )
  assert.throws(() => act(r, 'Release', { tag: 'OTHER' }, manager, 'other'))
  assert.equal(act(r, 'Release', f, manager, 'other').status, 'released')
})
