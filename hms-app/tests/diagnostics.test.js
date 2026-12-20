import assert from 'node:assert/strict'
import test from 'node:test'
import { advanceDiagnostic, diagnosticServices } from '../src/lib/diagnostics.js'
import { summarizePatientBilling } from '../src/lib/reportAmounts.js'

const actor = { userId: 'actor', name: 'Fictional reviewer' }
const now = '2026-12-08T10:00:00Z'
const order = (id) => ({
  service: diagnosticServices.find((service) => service.id === id),
  status: 'ordered', revision: 1, releases: [], history: [],
})
const apply = (current, action, input = {}, specimenId) => advanceDiagnostic(current, action, input, actor, now, specimenId)

test('recollects with a distinct specimen identity and remembers the rejected specimen', () => {
  const collected = apply(order('fbc'), 'collect', {}, 'sample-1')
  assert.throws(() => apply(collected, 'reject'), /handoff details/)
  const rejected = apply(collected, 'reject', { detail: 'Container mismatch' })
  const recollected = apply(rejected, 'collect', {}, 'sample-2')
  const received = apply(recollected, 'receive')
  assert.equal(received.accessionId, 'sample-2')
  assert.equal(received.history.find((event) => event.action === 'reject').specimenId, 'sample-1')
})

test('publishes only signed versions and preserves release history during amendment', () => {
  const completed = apply(apply(order('cxr'), 'arrive'), 'complete')
  assert.throws(() => apply(completed, 'release'), /unavailable/)
  const report = { findings: 'Fictional finding', impression: 'Fictional impression' }
  const review = apply(completed, 'review', { report })
  const released = apply(apply(review, 'sign'), 'release')
  const amendment = apply(released, 'amend', { detail: 'Fictional correction' })
  const updated = apply(amendment, 'review', { report: { ...report, findings: 'Corrected' } })
  const final = apply(apply(updated, 'sign'), 'release')
  assert.equal(amendment.releases.length, 1)
  assert.equal(final.releases.length, 2)
  assert.equal(final.releases[0].report.findings, report.findings)
  assert.equal(final.releases[1].report.findings, 'Corrected')
})

test('attributes diagnostic billing to its clinician and keeps receipts independent', () => {
  const charge = { type: 'diagnostics', label: 'Full blood count', qty: 1, unitPrice: 5000.01, doctorId: 'doctor-1', doctorName: 'Fictional doctor' }
  const visits = [{ id: 'visit-1', openedAt: now, charges: [charge] }]
  const summary = summarizePatientBilling(visits, [], Date.parse(now))
  assert.deepEqual(summary.services, [['diagnostics', 500001]])
  assert.deepEqual(summary.diagnosticServices, [['Full blood count', 500001]])
  assert.equal(summary.doctors[0].diagnostics, 500001)
  assert.equal(summary.netPatientPayments, 0)
})

test('unpaid sample collection blocked except emergency or authorised credit',()=>{
 const pending={...order('fbc'),paymentRequired:true}
 assert.throws(()=>apply(pending,'collect',{},'a'),/payment/)
 for (const extra of [{emergency:true},{creditApproval:{by:'admin',reason:'approved',at:now}},{paid:true}])
  assert.equal(apply({...pending,...extra},'collect',{},'b').status,'collected')
 assert.throws(()=>apply({...pending,service:{kind:'study'}},'arrive'),/payment/)
 assert.throws(()=>apply(pending,'refer',{detail:'Referral'}),/payment/)
})
