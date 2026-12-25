// Only imported by the browser-only demo build.
import { getDB } from '@/data/db'
import { ensureHospitalSeed, HOSPITAL_ID } from '@/data/seed'
import { hospitalConfig } from '@/lib/hospital'
import { careSummary } from '../../../../backend/src/care/summary.js'
import { sampleMember } from '../../../../backend/src/shared/careTraining.js'
export async function readSample() {
  await ensureHospitalSeed()
  const db = await getDB()
  const tx = db.transaction(['patients', 'visits', 'payments', 'hospitals'])
  const { patientId, number } = sampleMember
  const [patient, hospital, visits, payments] = await Promise.all([
    tx.objectStore('patients').get(patientId),
    tx.objectStore('hospitals').get(HOSPITAL_ID),
    tx.objectStore('visits').index('by_patient').getAll(patientId),
    tx.objectStore('payments').index('by_hospital').getAll(HOSPITAL_ID),
  ])
  if (patient?.hospitalId !== HOSPITAL_ID || patient.dibiaId !== number || patient.deleted)
    throw Error('Unavailable')
  return {
    ...sampleMember,
    name: patient.fullName,
    facility: hospital.name,
    local: patient.hospitalNo,
    ...careSummary(HOSPITAL_ID, patientId, visits, payments, hospitalConfig(hospital)),
  }
}
