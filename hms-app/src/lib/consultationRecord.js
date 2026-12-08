// Outpatient consultation note: field order, labels and the data-sharing boundary.
//
// Data rule (Dibia): the history of presenting complaint and the treatment plan stay
// private to the facility that wrote them. Only the fields in CROSS_FACILITY_FIELDS may
// ever leave the facility as part of a patient's cross-facility record. Any future sharing
// path (FHIR export, network patient summary, referral letter to another facility) must
// build its payload with crossFacilitySummary() and never read consultation fields directly.

export const CONSULTATION_FIELDS = [
  { key: 'presentingComplaint', label: 'Presenting complaint', required: true },
  { key: 'historyOfPresentingComplaint', label: 'History of presenting complaint' },
  { key: 'drugAllergyHistory', label: 'Drug and allergy history' },
  { key: 'pastMedicalSurgicalHistory', label: 'Past medical and surgical history' },
  { key: 'familySocialHistory', label: 'Family and social history' },
  { key: 'examination', label: 'Examination findings' },
  { key: 'diagnosis', label: 'Diagnosis', required: true },
  { key: 'treatmentPlan', label: 'Treatment plan', required: true },
]

export const CROSS_FACILITY_FIELDS = Object.freeze([
  'presentingComplaint',
  'drugAllergyHistory',
  'pastMedicalSurgicalHistory',
  'familySocialHistory',
])

export const FACILITY_ONLY_FIELDS = Object.freeze(
  CONSULTATION_FIELDS.map((field) => field.key).filter((key) => !CROSS_FACILITY_FIELDS.includes(key)),
)

// Labels for notes signed before the structured note existed, so older records still display.
const LEGACY_LABELS = {
  reason: 'Reason for visit', history: 'Relevant history and current medicines', exam: 'Examination',
  observations: 'Additional observations and vitals', workingDiagnosis: 'Working diagnosis',
  finalDiagnosis: 'Final diagnosis', assessment: 'Assessment', plan: 'Plan and instructions',
}

export function consultationEntries(fields = {}) {
  const current = CONSULTATION_FIELDS.filter(({ key }) => fields[key]).map(({ key, label }) => [key, label])
  const legacy = Object.entries(LEGACY_LABELS).filter(([key]) => fields[key])
  return [...current, ...legacy].map(([key, label]) => ({ key, label, value: fields[key] }))
}

export function missingRequired(fields = {}) {
  return CONSULTATION_FIELDS.filter(({ key, required }) => required && !String(fields[key] || '').trim())
    .map(({ label }) => label)
}

export function consultationDiagnosis(fields = {}) {
  return fields.diagnosis || fields.finalDiagnosis || fields.workingDiagnosis || ''
}

export function isCrossFacilityField(key) {
  return CROSS_FACILITY_FIELDS.includes(key)
}

// The only permitted way to build the cross-facility view of a signed consultation.
// Copies allow-listed fields only; anything else (including history of presenting
// complaint, treatment plan, examination, diagnosis and legacy free-text) is dropped.
export function crossFacilitySummary(note) {
  const fields = note?.fields || {}
  const summary = {}
  for (const key of CROSS_FACILITY_FIELDS) {
    const value = typeof fields[key] === 'string' ? fields[key].trim() : ''
    if (value) summary[key] = value
  }
  return { encounterId: note?.id || null, signedAt: note?.at || null, fields: summary }
}
