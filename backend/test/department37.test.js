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
import mod from '../src/departments/d37.js'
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
test('different specialty fields and no self-signing', () => {
  for (const s of mod.steps.filter((step) => step.from.includes('new'))) {
    const f = Object.fromEntries(
      Object.entries(s.fields).map(([k, v]) => [
        k,
        Array.isArray(v) ? v[0] : v === 'date' ? '2026-12-20' : '1',
      ]),
    )
    const r = act(null, s.title, f, doctor)
    assert.throws(() => act(r, 'Review form', { review: 'test' }, doctor))
    assert.equal(
      act(r, 'Review form', { review: 'test' }, doctor, 'other').data.specialty,
      s.title,
    )
  }
})

test('physiotherapy records mobility support and requires independent senior review', () => {
  const fields = {
    patient: 'PT09', date: '2026-12-20', functionalGoal: 'Chair transfer',
    mobility: 'Assisted', supportRequired: 'Two staff', precautions: 'Fall risk',
    activity: 'Seated exercise', response: 'Stopped for rest',
    followUp: 'Reassess next visit', observations: 'Training example',
  }
  const draft = (changes) => act(null, 'Physiotherapy', { ...fields, ...changes }, nurse)
  assert.throws(() => draft({ precautions: ' ' }), /precautions/)
  assert.throws(() => draft({ mobility: 'Unknown' }), /mobility/)
  assert.throws(() => act(null, 'Physiotherapy', fields, admin))
  const record = draft({})
  assert.equal(record.status, 'draft')
  const review = (level) => act(record, 'Review form', { review: 'Checked' }, doctor, 'other', [], now, level)
  assert.throws(() => review('student'), /senior/)
  assert.equal(review('registrar').data.supportRequired, 'Two staff')
})
