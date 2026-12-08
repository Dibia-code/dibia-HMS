export const diagnosticServices = [
  { id: 'fbc', name: 'Full blood count', synonyms: 'FBC CBC complete blood count', area: 'Haematology', kind: 'specimen', components: ['Haemoglobin', 'White cell count', 'Platelets'], priceKobo: 500000 },
  { id: 'uec', name: 'Urea, electrolytes and creatinine', synonyms: 'UEC EUCr renal panel', area: 'Chemistry', kind: 'specimen', components: ['Sodium', 'Potassium', 'Urea', 'Creatinine'], priceKobo: 850000 },
  { id: 'culture', name: 'Urine culture', synonyms: 'MCS C&S', area: 'Microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 650000 },
  { id: 'hbsag', name: 'Hepatitis B surface antigen', synonyms: 'HBsAg', area: 'Serology and immunology', kind: 'specimen', components: ['HBsAg'], priceKobo: 400000 },
  { id: 'urine', name: 'Urinalysis', synonyms: 'dipstick', area: 'Urinalysis', kind: 'specimen', components: ['Urinalysis'], priceKobo: 300000 },
  { id: 'histology', name: 'Histopathology', synonyms: 'biopsy', area: 'Pathology', kind: 'pathology', priceKobo: 1500000 },
  { id: 'cxr', name: 'Chest X-ray', synonyms: 'CXR chest radiograph', area: 'Radiology', kind: 'study', priceKobo: 1000000 },
  { id: 'us', name: 'Abdominal ultrasound', synonyms: 'USS sonography scan', area: 'Radiology', kind: 'study', priceKobo: 1200000 },
  { id: 'ct', name: 'CT study', synonyms: 'computed tomography', area: 'Radiology', kind: 'study', priceKobo: 5000000 },
  { id: 'mri', name: 'MRI study', synonyms: 'magnetic resonance imaging', area: 'Radiology', kind: 'study', priceKobo: 7500000 },
  { id: 'ecg', name: '12-lead ECG', synonyms: 'EKG electrocardiogram', area: 'Cardiac diagnostics', kind: 'study', priceKobo: 800000 },
]

export const specimenBased = (order) => order.service.kind !== 'study'

export function diagnosticActions(order) {
  const actions = {
    ordered: specimenBased(order) ? { collect: 'Collect specimen' } : { arrive: 'Record arrival' },
    collected: { receive: 'Accession specimen', reject: 'Reject specimen' },
    received: { complete: 'Complete technical work', reject: 'Reject specimen' },
    rejected: { collect: 'Record recollection' },
    arrived: { complete: 'Complete study' },
    referred: { complete: 'Record referral report received' },
    completed: { draft: 'Save draft', review: 'Submit for review' },
    draft: { draft: 'Save draft', review: 'Submit for review' },
    review: { sign: 'Sign report', return: 'Return to draft' },
    signed: { release: 'Release report' },
    released: { amend: 'Start amendment' },
  }[order.status] || {}
  if (['ordered', 'received', 'arrived'].includes(order.status)) actions.refer = 'Refer out'
  if (['ordered', 'collected', 'rejected', 'arrived'].includes(order.status)) actions.route = 'Change location'
  if (['ordered', 'collected', 'received', 'rejected', 'arrived', 'referred'].includes(order.status)) actions.cancel = 'Cancel order'
  if (order.releases.length) actions.notify = 'Record critical notification'
  return actions
}

export function advanceDiagnostic(order, action, input, actor, at, sampleId) {
  if (!diagnosticActions(order)[action]) throw new Error('This action is unavailable for the current order.')
  const detail = input.detail?.trim()
  if (['reject', 'refer', 'amend', 'route', 'return', 'cancel', 'notify'].includes(action) && !detail) {
    throw new Error('Enter the required handoff details.')
  }
  const next = { ...order, updatedAt: at, revision: order.revision + 1 }
  const status = {
    collect: 'collected', receive: 'received', reject: 'rejected', arrive: 'arrived',
    complete: 'completed', refer: 'referred', draft: 'draft', review: 'review',
    cancel: 'cancelled', sign: 'signed', release: 'released', amend: 'draft', return: 'draft',
  }[action]
  next.status = status || order.status
  next.history = [...order.history, { action, detail, by: actor.userId, name: actor.name, at }]
  if (action === 'collect') next.specimenId = sampleId
  if (action === 'collect' || action === 'receive' || action === 'reject') {
    next.history.at(-1).specimenId = next.specimenId
  }
  if (action === 'receive') next.accessionId = order.specimenId
  if (action === 'collect') next.accessionId = null
  if (action === 'route') next.location = detail
  if (action === 'refer') next.referral = detail
  if (action === 'amend') {
    next.amendmentReason = detail
    next.signature = null
  }
  if (action === 'draft' || action === 'review') {
    const report = input.report
    const complete = order.service.components?.length
      ? order.service.components.every((name) => report.values?.[name]?.value?.trim())
      : report.findings?.trim() && report.impression?.trim()
    if (action === 'review' && !complete) throw new Error('Complete all result fields before submitting.')
    next.report = report
  }
  if (action === 'notify') {
    const channel = input.channel?.trim()
    const acknowledgement = input.acknowledgement?.trim()
    if (!channel) throw new Error('Enter how the recipient was notified.')
    next.notifications = [...(order.notifications || []), {
      recipient: detail, channel, at, by: actor.userId, version: order.releases.length,
      acknowledgement: acknowledgement || null,
    }]
  }
  if (action === 'sign') next.signature = { name: actor.name, by: actor.userId, at }
  if (action === 'release') {
    next.releases = [...order.releases, {
      report: order.report, signature: order.signature, releasedAt: at, releasedBy: actor.userId,
      reason: order.amendmentReason,
    }]
  }
  return next
}
