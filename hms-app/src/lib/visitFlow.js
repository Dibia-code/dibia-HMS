// Why a visit is where it is in the queue. The status moves by itself as staff work
// (doctor starts the note, prescription sent, pharmacy finished, bill paid); this says so.
export function statusNote(visit) {
  const c = visit?.clinical || {}
  if (visit?.type === 'inpatient' && visit.admission?.admittedAt && visit.status !== 'pending_discharge') {
    return visit.admission.ward ? `On ${visit.admission.ward}${visit.admission.bed ? `, ${visit.admission.bed}` : ''}` : 'Admitted, waiting for a bed'
  }
  switch (visit?.status) {
    case 'waiting': return c.triage ? 'Vitals done, waiting for the doctor' : visit.route?.doctor ? `Waiting for ${visit.route.doctor}` : 'Waiting to be seen'
    case 'with_doctor': return c.consultation ? 'Doctor reviewing after the consultation' : c.draft ? `${c.draft.author || 'The doctor'} is writing the clerking note` : 'With the doctor'
    case 'at_pharmacy': return 'Prescription sent to Pharmacy'
    case 'at_cashier': return visit.labOnly ? 'Lab tests to pay for' : 'Bill ready for Cashier'
    case 'pending_discharge': return 'Bill settled, ready to go home'
    default: return ''
  }
}
