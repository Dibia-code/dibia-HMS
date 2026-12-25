import { crossFacilitySummary } from '../../lib/consultationRecord.js'
const dateText = at => new Date(at).toLocaleDateString('en-GB', {
  day:'numeric', month:'long', year:'numeric', timeZone:'Africa/Lagos',
})

export function documentLetter(record) {
  if (record?.status !== 'signed' || !record.data?.signedBy) return null
  const {data:d, history} = record
  const sign = history.at(-1)
  if (sign.action !== 'Sign document' || sign.actor !== d.signedBy) return null
  const base = {sampleMark:record.sampleMark,date:dateText(sign.at), patient:d.patient || d.baby, ref:record.ref}
  switch (history[0].action) {
    case 'Draft referral':
      return {...base,title:'Referral letter',lines:[
        'To the clinical team at ' + d.destination.replace(/ · [\w-]+$/, ''),
        'Dear colleague,', 'Please assess this patient for the following reason.\n' + d.indication,
        'Clinical summary — ' + d.summary, 'Allergies — ' + d.allergies,
        'Medicines — ' + d.medicines, 'Please return your findings to the referring team.']}
    case 'Draft discharge':
      return {...base,title:'Discharge letter',lines:[
        'Dear colleague,', 'This patient was discharged on ' + d.eventDate + '.',
        'Diagnosis — ' + d.diagnosis, 'Clinical course — ' + d.course,
        'Medicines — ' + d.medicines, 'Pending results — ' + d.pendingResults,
        'Follow-up plan — ' + d.followUp]}
    case 'Register birth':
      return {...base,title:'Birth summary',lines:['Clinical record only. This is not a statutory certificate.',
        'Birth recorded on ' + d.eventDate + ' at ' + d.time + ', ' + d.place + '.',
        'Birth weight — ' + d.birthWeightGrams + ' g', 'Attendant — ' + d.attendant]}
    case 'Record death':
      return {...base,title:'Death summary',lines:['Clinical record only. This is not a statutory certificate.',
        'Death recorded on ' + d.eventDate + ' at ' + d.time + ', ' + d.place + '.',
        'Confirmation — ' + d.confirmation, 'Recorded cause — ' + d.cause, 'Coroner referral — ' + d.coronerReferral]}
    default: return null
  }
}

export function visitLetter(note, patient, visitNo) {
  const f = crossFacilitySummary(note).fields
  if (note?.fields?.destination !== 'referral' || !note.author || !note.at || !f.presentingComplaint) return null
  return {sampleMark:note.sampleMark,date:dateText(note.at),patient:[patient.fullName,patient.dibiaId].filter(Boolean).join(' · '),
    title:'Referral letter',ref:visitNo,signer:note.author,lines:[
      'Dear receiving clinician,','Please assess this patient and advise on further care.',
       f.presentingComplaint && 'Presenting complaint — ' + f.presentingComplaint,
      f.drugAllergyHistory && 'Drug and allergy history — ' + f.drugAllergyHistory,
      'Please return your findings to the referring team.'].filter(Boolean)}
}
