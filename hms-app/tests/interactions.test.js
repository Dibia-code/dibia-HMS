import test from 'node:test'
import assert from 'node:assert/strict'
import { INTERACTION_RULES, medicationAlerts, checkFlags } from '../src/lib/interactions.js'
import { activeMedicines } from '../src/lib/activeMedicines.js'

const products = [
  { id: 'pd_warf', name: 'Warfarin 5mg', genericName: 'warfarin' },
  { id: 'pd_diclo', name: 'Diclofenac 50mg', genericName: 'diclofenac' },
  { id: 'pd_tram', name: 'Tramadol 50mg', genericName: 'tramadol' },
  { id: 'pd_ibu', name: 'Ibuprofen 400mg', genericName: 'ibuprofen' },
]
// Emeka's seeded pending prescription (the review's repro).
const emekaRx = {
  id: 'rx_2', patientId: 'pt_3', status: 'pending', createdAt: '2026-12-08T08:00:00Z',
  lines: [
    { drugName: 'Warfarin 5mg', productId: 'pd_warf' }, { drugName: 'Diclofenac 50mg', productId: 'pd_diclo' },
    { drugName: 'Tramadol 50mg', productId: 'pd_tram' }, { drugName: 'ORS Sachets' },
  ],
}
const now = Date.parse('2026-12-08T12:00:00Z')

test('rules are a data table with severity and message', () => {
  for (const rule of INTERACTION_RULES) {
    assert.ok(rule.id && rule.a.length && rule.b.length && ['major', 'moderate'].includes(rule.severity) && rule.message)
  }
  assert.ok(INTERACTION_RULES.some((rule) => rule.a.includes('warfarin') && rule.b.includes('tramadol')))
})

test('repro: a second Diclofenac prescription for Emeka raises an interaction and a duplicate alert', () => {
  const current = activeMedicines({ patientId: 'pt_3', prescriptions: [emekaRx], products, now })
  const alerts = medicationAlerts({ drugs: [{ name: 'Diclofenac 50mg', generic: 'diclofenac' }], current })
  assert.ok(alerts.some((a) => a.kind === 'interaction' && /warfarin/i.test(a.message)), 'warfarin interaction')
  assert.ok(alerts.some((a) => a.kind === 'duplicate' && /same drug/.test(a.message)), 'same-drug duplicate')
  assert.ok(alerts.every((a) => a.drugs.includes('Diclofenac 50mg')))
  assert.match(alerts.find((a) => a.kind === 'interaction').message, /pending prescription/)
})

test('warfarin with tramadol is flagged', () => {
  const alerts = medicationAlerts({ drugs: [{ name: 'Warfarin 5mg', generic: 'warfarin' }, { name: 'Tramadol 50mg', generic: 'tramadol' }] })
  assert.equal(alerts.filter((a) => a.kind === 'interaction').length, 1)
  assert.equal(alerts[0].severity, 'major')
})

test('class duplicates: two NSAIDs', () => {
  const alerts = medicationAlerts({ drugs: [{ name: 'Ibuprofen 400mg', generic: 'ibuprofen' }], current: [{ name: 'Diclofenac 50mg', generic: 'diclofenac' }] })
  assert.equal(alerts.length, 1)
  assert.equal(alerts[0].kind, 'duplicate')
  assert.match(alerts[0].message, /NSAIDs/)
})

test('each alert appears once, even when both drugs are on the same prescription', () => {
  const drugs = [{ name: 'Warfarin 5mg', generic: 'warfarin' }, { name: 'Diclofenac 50mg', generic: 'diclofenac' }]
  const alerts = medicationAlerts({ drugs })
  assert.equal(alerts.length, 1)
  assert.deepEqual(alerts[0].drugs.sort(), ['Diclofenac 50mg', 'Warfarin 5mg'])
  // Older per-drug flags still point at both lines but share one alert id.
  const flags = checkFlags({ drugs })
  assert.equal(new Set(flags.map((f) => f.id)).size, 1)
})

test('earlier medicines alone never raise alerts; only combinations with a new line do', () => {
  const current = [{ name: 'Warfarin 5mg', generic: 'warfarin' }, { name: 'Diclofenac 50mg', generic: 'diclofenac' }]
  assert.equal(medicationAlerts({ drugs: [{ name: 'Paracetamol', generic: 'paracetamol' }], current }).length, 0)
})

test('allergy by class, and "no known allergies" is not an allergy', () => {
  assert.equal(medicationAlerts({ allergies: 'Penicillin', drugs: [{ name: 'Amoxicillin 500mg', generic: 'amoxicillin' }] })[0].kind, 'allergy')
  assert.equal(medicationAlerts({ allergies: 'No known allergies', drugs: [{ name: 'Amoxicillin 500mg', generic: 'amoxicillin' }] }).length, 0)
})

test('active medicines include ward orders and home medicines, and skip stopped orders and other patients', () => {
  const visits = [{ patientId: 'pt_3', status: 'with_doctor', demoWardEvents: [
    { kind: 'order', id: 'o1', medicine: 'Ibuprofen 400mg' },
    { kind: 'order', id: 'o2', medicine: 'Ceftriaxone 1g' }, { kind: 'order-state', orderId: 'o2', state: 'stopped' },
    { kind: 'reconciliation', medicine: 'Lisinopril 10mg' },
  ] }, { patientId: 'pt_9', status: 'with_doctor', demoWardEvents: [{ kind: 'order', id: 'o3', medicine: 'Warfarin' }] }]
  const meds = activeMedicines({ patientId: 'pt_3', visits, products, now })
  assert.deepEqual(meds.map((m) => [m.name, m.source]), [['Ibuprofen 400mg', 'ward medication order'], ['Lisinopril 10mg', 'home medicine']])
})

test('old dispensed prescriptions drop off after 30 days; the current prescription is excluded', () => {
  const old = { ...emekaRx, id: 'old', status: 'dispensed', createdAt: '2026-10-01T08:00:00Z' }
  assert.equal(activeMedicines({ patientId: 'pt_3', prescriptions: [old], now }).length, 0)
  assert.equal(activeMedicines({ patientId: 'pt_3', prescriptions: [emekaRx], excludePrescriptionId: 'rx_2', now }).length, 0)
})

test('active medicines tolerate lists that are still loading (null)', () => {
  assert.deepEqual(activeMedicines({ patientId: 'pt_3', prescriptions: null, visits: null, products: null }), [])
})
