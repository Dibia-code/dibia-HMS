// Bed occupancy for admissions. A space is taken while an open inpatient visit is placed in it.
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase()

export function occupiedSpaces(visits, wardName, exceptVisitId) {
  return new Map((visits || [])
    .filter((visit) => visit.id !== exceptVisitId && visit.type === 'inpatient' && visit.status !== 'closed' &&
      !visit.admission?.dischargedAt && visit.admission?.bed && same(visit.admission.ward, wardName))
    .map((visit) => [visit.admission.bed.trim().toLowerCase(), visit]))
}

export function freeSpaces(ward, visits, exceptVisitId) {
  const taken = occupiedSpaces(visits, ward?.name, exceptVisitId)
  return (ward?.spaces || []).filter((space) => !taken.has(space.trim().toLowerCase()))
}

export function bedTakenBy(visits, wardName, bed, exceptVisitId) {
  if (!String(bed || '').trim()) return null
  return occupiedSpaces(visits, wardName, exceptVisitId).get(bed.trim().toLowerCase()) || null
}

// Ward named in the doctor's admission instructions, e.g. "Medical Ward. Strict I/O chart".
export function wardFromInstructions(wards, text) {
  const lower = String(text || '').toLowerCase()
  return (wards || []).find((ward) => ward.name && lower.includes(ward.name.toLowerCase()))?.name || ''
}
