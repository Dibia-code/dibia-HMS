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
import mod from '../src/departments/d32.js'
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
test('claim cover, fee, rejection and corrected batch trace', () => {
  const f = {
    patient: 'P1',
    membership: 'M1',
    serviceDate: '2026-12-20',
    coverStart: '2026-01-01',
    coverEnd: '2026-12-31',
    verificationRef: 'V1',
    claimLine: 'L1',
  }
  assert.throws(() =>
    act(null, 'Verify enrolment', { ...f, coverEnd: '2026-11-01' }, admin),
  )
  let r = act(null, 'Verify enrolment', f, admin)
  for (const batch of ['B1', 'B2']) {
    r = act(
      r,
      'Authorise tariff',
      {
        authorisationCode: 'A1',
        tariffCode: 'C1',
        tariffVersion: 'v1',
        quantity: '2',
        unitNaira: '200.25',
      },
      admin,
    )
    assert.equal(r.data.totalNaira, 400.5)
    r = act(r, 'Add to batch', { batch }, admin)
    r = act(
      r,
      'Record external submission',
      { submissionRef: 'S' + batch },
      admin,
    )
    if (batch === 'B1')
      r = act(
        r,
        'Record rejection',
        { rejectionCode: 'R', correctionNeeded: 'Code' },
        admin,
      )
  }
  assert.equal(r.data.attempt, 2)
  assert.throws(() =>
    act(r, 'Record remittance', { remittance: 'X', amountNaira: '30' }, admin),
  )
})
