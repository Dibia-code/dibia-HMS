// Audit trail helpers. View entries are action 'record.viewed' with kind
// 'view'; everything else counts as a change (logins and settings included).

export const isView = (entry) => entry.kind === 'view' || entry.action === 'record.viewed'

export function auditKind(entry) {
  return isView(entry) ? 'view' : 'change'
}

// Entries about one patient: tagged with patientId, or (older entries) whose
// record reference starts with the patient's name.
export function belongsToPatient(entry, patient) {
  if (!patient) return true
  if (entry.patientId) return entry.patientId === patient.id
  const ref = String(entry.ref || '').toLowerCase()
  const name = String(patient.fullName || '').toLowerCase()
  return Boolean(name) && (ref === name || ref.startsWith(`${name} ·`) || ref.startsWith(`${name} `))
}

export function patientAuditEntries(entries, patient, kind = 'all') {
  return entries
    .filter((entry) => belongsToPatient(entry, patient) && (kind === 'all' || auditKind(entry) === kind))
    .map((entry) => ({ ...entry, kind: auditKind(entry) }))
    .sort((a, b) => String(b.at).localeCompare(String(a.at)))
}
