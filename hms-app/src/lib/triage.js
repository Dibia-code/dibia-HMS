// Outpatient nursing triage helpers shared by the Nursing and Doctor workspaces.

// Outpatients who are still waiting for (or with) the doctor and have no signed consultation.
export function awaitingConsultation(visit) {
  return visit.type !== 'inpatient' && ['waiting', 'with_doctor'].includes(visit.status) && !visit.clinical?.consultation
}

export function vitalsSummary(vitals) {
  if (!vitals) return ''
  return [
    vitals.bloodPressure && `BP ${vitals.bloodPressure}`, vitals.pulse && `HR ${vitals.pulse}`,
    vitals.temperature && `${vitals.temperature} °C`, vitals.respiratoryRate && `RR ${vitals.respiratoryRate}`,
    vitals.oxygen && `SpO₂ ${vitals.oxygen}%`, vitals.weight && `${vitals.weight} kg`,
  ].filter(Boolean).join(' · ')
}
