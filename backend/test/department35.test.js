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
import mod from '../src/departments/d35.js'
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
test('oxygen threshold, failed sterilisation and linen count', () => {
  assert.equal(
    act(
      null,
      'Record oxygen',
      { location: 'A', availableLitres: '4', reserveLitres: '5' },
      nurse,
    ).status,
    'low oxygen',
  )
  const load = act(
    null,
    'Receive sterile load',
    { batch: 'B1', steriliser: 'S1', items: 'test' },
    nurse,
  )
  const hold = act(
    load,
    'Check cycle',
    { cycleRef: 'R1', cycleResult: 'Failed' },
    manager,
  )
  assert.throws(() =>
    act(hold, 'Issue batch', { destination: 'A', receivedBy: 'T' }, nurse),
  )
  assert.throws(() =>
    act(
      act(null, 'Receive soiled linen', { pieces: '3', source: 'A' }, nurse),
      'Confirm laundry',
      { washedPieces: '2', processRef: 'C' },
      nurse,
    ),
  )
})
