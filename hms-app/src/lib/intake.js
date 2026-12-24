import {phoneKey} from "./patients.js"
export function patientNames(patient) {
  const firstName = patient.firstName?.trim() || ''
  const surname = patient.surname?.trim() || ''
  const otherNames = patient.otherNames?.trim() || ''
  if (!firstName || !surname) throw new Error('Enter first name and surname.')
  return { firstName, surname, otherNames, fullName: [firstName, otherNames, surname].filter(Boolean).join(' ') }
}

export function patientMatches(patients, input) {
  const words = input.toLowerCase().trim().split(/\s+/)
  if (words.join('').length < 2) return []
  return (patients || []).filter(p => {
    const text = [p.fullName, p.dibiaId, p.phone].join(' ').toLowerCase()
    const q = phoneKey(input)
    const byPhone = q.length >= 10 && [p.phone,p.kinPhone].some(n => phoneKey(n) === q)
    return !p.deleted && (byPhone || words.every(w => text.includes(w)))
  }).slice(0, 6)
}
