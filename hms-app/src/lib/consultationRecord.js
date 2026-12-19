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

// Orders (prescription, lab, billed investigation) need at least the reason for the visit and a
// working diagnosis or assessment. Returns { fieldKey: message } for each missing field.
export function orderBlockers(fields = {}, round = false) {
  const has = (key) => Boolean(String(fields[key] || '').trim())
  const errors = {}
  if (round) {
    if (!has('reason')) errors.reason = 'Enter the reason for review before ordering.'
    if (!has('workingDiagnosis') && !has('assessment')) errors.workingDiagnosis = 'Enter a working diagnosis or assessment before ordering.'
  } else {
    if (!has('presentingComplaint')) errors.presentingComplaint = 'Enter the presenting complaint (reason for the visit) before ordering.'
    if (!has('diagnosis')) errors.diagnosis = 'Enter a working diagnosis or assessment before ordering.'
  }
  return errors
}

// A visit cannot be closed as completed (discharged) while the doctor's note is an unsigned draft.
export function unsignedNoteBlocksClose(visit, reason) {
  if (reason !== 'discharged') return ''
  const clinical = visit?.clinical || {}
  if (clinical.draft && !clinical.consultation) return 'The consultation note is still an unsigned draft. The doctor must sign it before the visit is completed.'
  if (clinical.roundDraft) return 'A ward round note is still an unsigned draft. The doctor must sign it before discharge.'
  return ''
}

export function consultationDiagnosis(fields = {}) {
  return fields.diagnosis || fields.finalDiagnosis || fields.workingDiagnosis || ''
}

// The working diagnosis behind a prescription: its own encounter (consultation, round or draft),
// else the visit's signed consultation. Shown to the pharmacist; it stays within this facility.
export function encounterDiagnosis(clinical, encounterId) {
  if (!clinical) return ''
  const notes = [clinical.consultation, clinical.draft, clinical.roundDraft, ...(clinical.rounds || [])].filter(Boolean)
  const linked = encounterId && notes.find((note) => note.id === encounterId)
  return consultationDiagnosis(linked?.fields) || consultationDiagnosis(clinical.consultation?.fields)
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
