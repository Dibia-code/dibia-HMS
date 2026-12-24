import { test } from 'node:test'
import assert from 'node:assert/strict'
import { side, prepare, advance, destination } from '../src/referrals/policy.js'
const route = {
  id: 'AB',
  target: 'Test Hospital',
  sender: 'H1',
  origin: 'B1',
  clinician: 'D1',
  recipient: 'H2',
  destination: 'B2',
  receiver: 'L1',
  specialty: 'laboratory_technician',
}
const actor = { tenantId: 'H1', branchId: 'B1', sub: 'D1', roles: ['doctor'] }
const doc = {
  status: 'signed',
  history: [{ action: 'Draft referral' }],
  data: {
    patient: 'P1',
    signedBy: 'D1',
    destination: destination(route),
    indication: 'Review',
    allergies: 'Unknown',
    medicines: 'Unknown',
    summary: 'Fictional',
    phone: 'private',
  },
}
const req = { consent: true, evidence: 'TEST-01' }
test('route binds professional, role and both branch identities', () => {
  assert.equal(side(route, actor), 'out')
  for (const patch of [
    { sub: 'other' },
    { roles: ['facility_admin'] },
    { branchId: 'B3' },
    { tenantId: 'H2' },
    { permDenies: ['clinical.workspace'] },
  ])
    assert.equal(side(route, { ...actor, ...patch }), null)
  assert.equal(
    side(route, {
      tenantId: 'H2',
      branchId: 'B2',
      sub: 'L1',
      roles: ['laboratory_technician'],
    }),
    'in',
  )
})
test('signature, exact destination and recorded consent are mandatory', () => {
  for (const patch of [
    { status: 'draft' },
    { history: [] },
    { data: { ...doc.data, signedBy: 'someone' } },
    { data: { ...doc.data, destination: 'Test Hospital' } },
  ])
    assert.throws(() => prepare(route, { ...doc, ...patch }, actor, req))
  for (const patch of [{ consent: false }, { evidence: '' }])
    assert.throws(() => prepare(route, doc, actor, { ...req, ...patch }))
  assert.deepEqual(Object.keys(prepare(route, doc, actor, req)), [
    'indication',
    'allergies',
    'medicines',
    'summary',
  ])
})
test('no pre-acceptance, replay, wrong-direction or withdrawn reads', () => {
  assert.throws(() => advance('in', 'sent', 'accept', false))
  assert.equal(advance('in', 'sent', 'accept', true), 'accepted')
  assert.equal(advance('in', 'accepted', 'complete'), 'completed')
  assert.equal(advance('out', 'completed', 'withdraw'), 'withdrawn')
  for (const status of ['sent', 'declined', 'withdrawn', 'expired'])
    assert.throws(() => advance('in', status, 'view'))
  assert.throws(() => advance('in', 'accepted', 'accept', true))
  assert.throws(() => advance('out', 'accepted', 'view'))
})
