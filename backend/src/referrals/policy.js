import { requireThat as check } from '../departments/core.js'

export function side(route, actor) {
  const { tenantId, branchId, sub, roles = [], permDenies = [] } = actor
  if (
    !tenantId ||
    !branchId ||
    !sub ||
    !route ||
    route.sender === route.recipient ||
    ['clinical.workspace', 'department.read', 'referrals.read'].some((x) =>
      permDenies.includes(x),
    )
  )
    return null
  if (
    route.sender === tenantId &&
    route.origin === branchId &&
    route.clinician === sub &&
    roles.includes('doctor')
  )
    return 'out'
  if (
    route.recipient === tenantId &&
    route.destination === branchId &&
    route.receiver === sub &&
    roles.includes(route.specialty)
  )
    return 'in'
  return null
}
export function destination(route) {
  return route.target + ' · ' + route.id
}
export function prepare(route, doc, actor, req) {
  check(
    side(route, actor) === 'out' &&
      doc?.status === 'signed' &&
      doc.data.signedBy === actor.sub &&
      doc.history?.[0]?.action === 'Draft referral' &&
      doc.data.destination === destination(route),
    'Use your signed referral addressed to this verified branch.',
  )
  check(
    req.consent === true &&
      typeof req.evidence === 'string' &&
      /^[A-Za-z0-9_-]{3,64}$/.test(req.evidence),
    'Record consent for this referral and destination first.',
  )
  const { indication, allergies, medicines, summary } = doc.data
  check(
    [indication, allergies, medicines, summary].every(
      (v) => typeof v === 'string' && v.trim(),
    ),
    'Incomplete letter',
  )
  return { indication, allergies, medicines, summary }
}
export function advance(direction, status, op, confirmed) {
  if (
    direction === 'out' &&
    op === 'withdraw' &&
    ['sent', 'accepted', 'completed'].includes(status)
  )
    return 'withdrawn'
  if (direction === 'in') {
    if (status === 'sent' && op === 'accept' && confirmed === true)
      return 'accepted'
    if (status === 'sent' && op === 'decline') return 'declined'
    if (status === 'accepted' && op === 'complete') return 'completed'
    if (['accepted', 'completed'].includes(status) && op === 'view')
      return status
  }
  check(false, 'Referral unavailable or action already completed.')
}
