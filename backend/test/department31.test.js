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
import mod from '../src/departments/d31.js'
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
test('separate chart types and cumulative fluid balance without guessed missing readings', () => {
  let r = act(
    null,
    'Begin chart',
    { patient: 'P1', shift: 'Night', date: '2026-12-22', chart: 'Fluid' },
    nurse,
  )
  const f = {
    intakeMl: '850',
    outputMl: '650',
    observedAt: '21:00',
    notes: 'measured',
  }
  assert.throws(() => act(r, 'Record Newborn', f, nurse))
  r = act(r, 'Record Fluid', f, nurse)
  r = act(
    r,
    'Log missing interval',
    { interval: '22:00', reason: 'missing' },
    nurse,
  )
  assert.equal(r.data.netMl, 200)
  assert.equal(
    act(r, 'Record Fluid', { ...f, observedAt: '23:00' }, nurse).data.netMl,
    400,
  )
})
