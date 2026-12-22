import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  checkReview,
  openFor,
  clinical,
  transition,
  action,
} from '../src/departments/core.js'
const a = { id: 'lead', roles: ['facility_admin'] },
  now = Date.UTC(2026, 11, 21)
const fields = {
  name: 'Reviewer A',
  role: 'Lead',
  decisions: 'Approved within scope',
  date: '2026-12-20',
  approved: 'Approved',
}
test('clinical modules default locked, staging is explicit, removal relocks', () => {
  for (const id of clinical) {
    assert.equal(openFor(id, null, false), false)
    assert.equal(openFor(id, null, true), true)
    assert.equal(openFor(id, { enabled: true }, false), false)
    assert.ok(openFor(id, checkReview({ fields }, a, now), false))
    assert.equal(
      openFor(id, checkReview({ op: 'disable' }, a, now), false),
      false,
    )
  }
})
test('no blank review, invalid date, unauthorised or unsigned activation', () => {
  for (const key in fields)
    assert.throws(() =>
      checkReview({ fields: { ...fields, [key]: ' ' } }, a, now),
    )
  for (const date of ['2030-01-01', '2026-02-30'])
    assert.throws(() => checkReview({ fields: { ...fields, date } }, a, now))
  assert.throws(() => checkReview({ fields }, { roles: ['doctor'] }, now))
})
test('reject replay, untrusted fields and unauthorised roles', () => {
  const mod = {
    steps: [action('Start', 'new', 'open', a.roles, { text: 'text' })],
  }
  const req = {
    ref: 'A1',
    fields: { text: 'ok', role: 'chief' },
    version: 0,
    op: 'Start',
  }
  const r = transition(mod, null, req, a, now)
  assert.deepEqual(r.data, { text: 'ok' })
  assert.throws(() => transition(mod, r, req, a, now))
  assert.throws(() =>
    transition(mod, null, req, { id: 'other', roles: [] }, now),
  )
})
