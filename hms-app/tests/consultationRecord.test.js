import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CONSULTATION_FIELDS, CROSS_FACILITY_FIELDS, FACILITY_ONLY_FIELDS,
  consultationEntries, crossFacilitySummary, missingRequired,
} from '../src/lib/consultationRecord.js'

const note = {
  id: 'enc-1', at: '2026-12-08T10:00:00Z',
  fields: {
    presentingComplaint: 'Fever for three days',
    historyOfPresentingComplaint: 'Fictional private narrative',
    drugAllergyHistory: 'No known drug allergies',
    pastMedicalSurgicalHistory: 'Appendicectomy 2010',
    familySocialHistory: 'Non-smoker',
    examination: 'Fictional finding',
    diagnosis: 'Fictional diagnosis',
    treatmentPlan: 'Fictional private plan',
    plan: 'Legacy plan text',
    destination: 'cashier',
  },
}

test('cross-facility summary carries only the four allow-listed history fields', () => {
  const summary = crossFacilitySummary(note)
  assert.deepEqual(Object.keys(summary.fields).sort(), [...CROSS_FACILITY_FIELDS].sort())
  const serialized = JSON.stringify(summary)
  assert.ok(!serialized.includes('private narrative'))
  assert.ok(!serialized.includes('private plan'))
  assert.ok(!serialized.includes('Legacy plan'))
})

test('history of presenting complaint and treatment plan are never shareable', () => {
  assert.ok(!CROSS_FACILITY_FIELDS.includes('historyOfPresentingComplaint'))
  assert.ok(!CROSS_FACILITY_FIELDS.includes('treatmentPlan'))
  assert.ok(FACILITY_ONLY_FIELDS.includes('historyOfPresentingComplaint'))
  assert.ok(FACILITY_ONLY_FIELDS.includes('treatmentPlan'))
  assert.throws(() => { CROSS_FACILITY_FIELDS.push('treatmentPlan') }, TypeError)
})

test('every consultation field is either shareable or facility-only', () => {
  for (const { key } of CONSULTATION_FIELDS) {
    assert.notEqual(CROSS_FACILITY_FIELDS.includes(key), FACILITY_ONLY_FIELDS.includes(key), key)
  }
})

test('signing requires presenting complaint, diagnosis and treatment plan', () => {
  assert.deepEqual(missingRequired({}), ['Presenting complaint', 'Diagnosis', 'Treatment plan'])
  assert.deepEqual(missingRequired(note.fields), [])
})

test('older notes still display their legacy fields', () => {
  const entries = consultationEntries({ reason: 'Cough', assessment: 'Viral', plan: 'Fluids' })
  assert.deepEqual(entries.map((entry) => entry.label), ['Reason for visit', 'Assessment', 'Plan and instructions'])
})

test('orders need a reason for the visit and a working diagnosis', async () => {
  const { orderBlockers } = await import('../src/lib/consultationRecord.js')
  assert.deepEqual(Object.keys(orderBlockers({})), ['presentingComplaint', 'diagnosis'])
  assert.deepEqual(orderBlockers({ presentingComplaint: 'Fever', diagnosis: 'Malaria' }), {})
  assert.deepEqual(Object.keys(orderBlockers({ reason: 'Review' }, true)), ['workingDiagnosis'])
  assert.deepEqual(orderBlockers({ reason: 'Review', assessment: 'Improving' }, true), {})
})

test('a visit cannot be completed while the doctor note is an unsigned draft', async () => {
  const { unsignedNoteBlocksClose, encounterDiagnosis } = await import('../src/lib/consultationRecord.js')
  const draft = { clinical: { draft: { id: 'd1', fields: { diagnosis: 'Malaria' } } } }
  assert.match(unsignedNoteBlocksClose(draft, 'discharged'), /unsigned/)
  assert.equal(unsignedNoteBlocksClose(draft, 'left'), '')
  assert.equal(unsignedNoteBlocksClose({ clinical: { consultation: { id: 'c1' } } }, 'discharged'), '')
  assert.equal(encounterDiagnosis(draft.clinical, 'd1'), 'Malaria')
})
