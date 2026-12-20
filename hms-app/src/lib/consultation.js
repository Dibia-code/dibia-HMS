import { uuid } from './id.js'

export const DEPARTMENT_CATALOG = {
  'Family Medicine': ['General outpatient'],
  'Internal Medicine': ['Cardiology', 'Neurology', 'Gastroenterology', 'Nephrology', 'Endocrinology', 'Respiratory Medicine', 'Dermatology'],
  Paediatrics: ['Neonatology', 'Paediatric Emergency', 'Paediatric Outpatient', 'Paediatric Cardiology'],
  'Obstetrics and Gynaecology': ['Antenatal', 'Labour Ward', 'Gynaecology', 'Fertility'],
  Surgery: ['General Surgery', 'Urology', 'Neurosurgery', 'Plastic Surgery', 'Cardiothoracic Surgery'],
  Orthopaedics: [], ENT: [], Ophthalmology: [], Dental: [], Psychiatry: [], Oncology: [],
  'Emergency Medicine': ['Emergency'],
  'Anaesthesia and Critical Care': ['Intensive Care Unit', 'High Dependency Unit'],
  Radiology: [], Laboratory: [], Pharmacy: [], Physiotherapy: [], 'Nutrition and Dietetics': [],
}

export function activeDoctors(staff, roles) {
  const doctors = new Set((roles || []).filter((role) => role.role === 'doctor').map((role) => role.staffId))
  return (staff || []).filter((person) => person.active !== false &&
    (doctors.has(person.id) || person.profession?.toLowerCase() === 'doctor'))
}

export function eligibleDoctors(doctors, department, unitId) {
  const unit = department?.units?.find((item) => item.id === unitId)
  return doctors.filter(({ id }) =>
    (!department?.doctorIds || department.doctorIds.includes(id)) &&
    (!unit?.doctorIds || unit.doctorIds.includes(id)))
}

export function consultationRate(department, doctorId) {
  return Number(department?.doctorFees?.[doctorId] ?? department?.fee ?? 0)
}

export function consultationRoute(department, unitId, doctor) {
  const unit = department?.units?.find((item) => item.id === unitId)
  return {
    departmentId: department?.id || null,
    department: department?.name || '',
    unitId: unit?.id || null,
    unit: unit?.name || '',
    doctorId: doctor?.id || null,
    doctor: doctor?.name || '',
    emergency: [department?.name, unit?.name].some((name) => /^(emergency|emergency medicine|paediatric emergency)$/i.test(name || '')),
  }
}

export function consultationCharges(charges = [], route, fee, hasPayments = false) {
  if(!route?.department?.trim()) throw Error('Choose a department before billing.')
  if(!Number.isFinite(fee) || fee<0) throw Error('Check the consultation rate.')
  const original = charges.find((line) => line.source === 'visit-routing') ||
    charges.find((line) => line.type === 'consultation' && !line.source)
  const label = ['Consultation', route.doctor || route.unit || route.department].filter(Boolean).join(', ')
  const attribution = { doctorId: route.doctorId || null, doctorName: route.doctor || '', department: route.department || '' }
  const line = { ...attribution, id: original?.id || uuid(), source: 'visit-routing', type: 'consultation', label, qty: 1, unitPrice: fee, at: original?.at || new Date().toISOString() }
  if (hasPayments) {
    const previous = (Number(original?.unitPrice) || 0) * (Number(original?.qty) || 1) +
      charges.filter((item) => item.source === 'visit-routing-adjustment').reduce((total, item) => total + item.unitPrice, 0)
    const delta = Math.round((fee - previous) * 100) / 100
    return delta === 0 ? charges : [...charges, ...(original ? [] : [{ ...line, unitPrice: 0 }]), {
      ...(original ? { doctorId: original.doctorId || null, doctorName: original.doctorName || '', department: original.department || '' } : attribution),
      id: uuid(), source: 'visit-routing-adjustment', type: 'adjustment',
      label: `Consultation adjustment, ${route.doctor || route.department || 'unassigned'}`, qty: 1, unitPrice: delta, at: new Date().toISOString(),
    }]
  }
  const remaining = charges.filter((item) => item !== original)
  return fee > 0 ? [line, ...remaining] : remaining
}

// Ward rounds: any doctor may review a current admission, not only the admitting doctor.
export function isOpenForWardRound(visit) {
  return visit?.type === 'inpatient' && visit.status !== 'closed' && !visit.admission?.dischargedAt && !visit.deleted
}

export function canReviewVisit(visit, clinician, departments) {
  if (isOpenForWardRound(visit)) return true
  if (visit.route?.doctorId) return visit.route.doctorId === clinician.id
  if (visit.route?.doctor) return visit.route.doctor === clinician.name
  if (visit.route?.emergency) return false
  if (!visit.route?.departmentId) return true
  const department = departments.find((item) => item.id === visit.route.departmentId)
  if (!department) return false
  const unit = department.units?.find((item) => item.id === visit.route.unitId)
  if (visit.route.unitId && !unit) return false
  return Boolean(department.doctorIds?.includes(clinician.id) || unit?.doctorIds?.includes(clinician.id)) &&
    eligibleDoctors([clinician], department, visit.route.unitId).length > 0
}

const lagosDay = new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'})
export function missingConsultationFees(visits,now=new Date()) {
  const today=lagosDay.format(now)
  return visits.filter(v=>!v.deleted && !v.labOnly && !v.pharmacyOnly && v.type!=='inpatient' &&
    v.route?.department!=='Pharmacy walk-in' && Number.isFinite(Date.parse(v.openedAt)) &&
    lagosDay.format(new Date(v.openedAt))===today &&
    !(v.charges || []).some(c=>c.type==='consultation' && Number(c.unitPrice)>0))
}
