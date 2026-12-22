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
import mod from '../src/departments/d30.js'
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
test('imaging blocks held patients and keeps a critical finding open until separate acknowledgement', () => {
  const f = {
    patient: 'P1',
    orderRef: 'R1',
    room: 'A',
    modality: 'CT',
    date: '2026-12-23',
    time: '09:30',
  }
  const r = act(null, 'Schedule', f, lab)
  assert.throws(() => act(null, 'Schedule', f, lab, 'a', [r]))
  const screening = {
    pregnancy: 'Review',
    contrastAllergy: 'Cleared',
    kidneyFunction: 'Cleared',
    assessment: 'test',
  }
  const hold = act(r, 'Safety check', screening, nurse)
  assert.throws(() =>
    act(hold, 'Record study', { privateArchiveId: 'IMG01' }, lab),
  )
  const study = act(
    act(hold, 'Safety check', { ...screening, pregnancy: 'Cleared' }, nurse),
    'Record study',
    { privateArchiveId: 'IMG01' },
    lab,
  )
  const report = act(
    study,
    'Sign report',
    {
      findings: 'test',
      impression: 'test',
      priority: 'Critical',
      recipient: 'Team',
    },
    doctor,
  )
  assert.equal(report.status, 'critical')
  assert.throws(() =>
    act(report, 'Acknowledge critical result', { response: 'seen' }, doctor),
  )
  assert.equal(
    act(
      report,
      'Acknowledge critical result',
      { response: 'seen' },
      doctor,
      'other',
    ).status,
    'acknowledged',
  )
})
