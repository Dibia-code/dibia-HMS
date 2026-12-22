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
import mod from '../src/departments/d38.js'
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
test('only the submitter confirms help resolution', () => {
  const ticket = act(
    null,
    'Request help',
    {
      area: 'Sync',
      deviceAlias: 'Tablet2',
      errorCode: 'E1',
      priority: 'Normal',
    },
    nurse,
  )
  const answer = act(
    ticket,
    'Respond',
    { guidance: 'Reconnect' },
    admin,
    'lead',
  )
  assert.throws(() =>
    act(answer, 'Confirm resolution', { result: 'Resolved' }, nurse, 'other', [
      answer,
    ]),
  )
  assert.equal(
    act(answer, 'Confirm resolution', { result: 'Resolved' }, nurse, 'actor1', [
      answer,
    ]).status,
    'closed',
  )
})
