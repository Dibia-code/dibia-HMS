// Surgery and theatre: booking -> pre-op -> theatre -> recovery -> done.
// Plain JS so the rules are testable with node --test.

export const STAGES = [
  { id: 'booked', label: 'Booked' },
  { id: 'pre_op', label: 'Pre-op' },
  { id: 'in_theatre', label: 'In theatre' },
  { id: 'recovery', label: 'Recovery' },
  { id: 'completed', label: 'Done' },
]
export const STAGE_LABEL = Object.fromEntries([...STAGES.map((s) => [s.id, s.label]), ['cancelled', 'Cancelled']])

export const URGENCY = [
  { id: 'elective', label: 'Elective' },
  { id: 'urgent', label: 'Urgent' },
  { id: 'emergency', label: 'Emergency' },
]

export const ANAESTHESIA = ['General', 'Spinal', 'Epidural', 'Regional block', 'Local', 'Sedation']

// Ward / pre-op nurse, before the patient goes to theatre.
export const PRE_OP_CHECKS = [
  { id: 'consent', label: 'Consent form signed and witnessed' },
  { id: 'fasting', label: 'Fasting confirmed (nil by mouth)' },
  { id: 'site', label: 'Operation site marked (side confirmed)' },
  { id: 'allergies', label: 'Allergies checked and band on' },
  { id: 'labs', label: 'Bloods, grouping and cross-match ready' },
  { id: 'iv', label: 'IV access in place' },
  { id: 'premed', label: 'Pre-medication given as ordered' },
  { id: 'prep', label: 'Jewellery, dentures, make-up removed; gown on' },
]

// WHO Surgical Safety Checklist, three pauses.
export const WHO_CHECKS = {
  sign_in: { label: 'Sign in (before anaesthesia)', items: [
    { id: 'identity', label: 'Patient confirmed identity, site, procedure and consent' },
    { id: 'site_marked', label: 'Site marked' },
    { id: 'machine', label: 'Anaesthesia machine and medication check complete' },
    { id: 'oximeter', label: 'Pulse oximeter on and working' },
    { id: 'airway', label: 'Difficult airway / aspiration risk assessed' },
    { id: 'blood_loss', label: 'Risk of >500 ml blood loss assessed; blood available if needed' },
  ] },
  time_out: { label: 'Time out (before incision)', items: [
    { id: 'team', label: 'Team members introduced by name and role' },
    { id: 'confirm', label: 'Patient, site and procedure confirmed aloud' },
    { id: 'antibiotic', label: 'Antibiotic prophylaxis given within the last 60 minutes' },
    { id: 'critical', label: 'Critical events reviewed (surgeon, anaesthetist, nurse)' },
    { id: 'imaging', label: 'Essential imaging displayed' },
  ] },
  sign_out: { label: 'Sign out (before patient leaves theatre)', items: [
    { id: 'procedure', label: 'Procedure name recorded' },
    { id: 'counts', label: 'Instrument, swab and needle counts correct' },
    { id: 'specimen', label: 'Specimens labelled' },
    { id: 'equipment', label: 'Equipment problems noted' },
    { id: 'recovery', label: 'Key concerns for recovery handed over' },
  ] },
}

// One tap stamps the time and the person. Order matters.
export const MILESTONES = [
  { id: 'in_theatre', label: 'Patient in theatre' },
  { id: 'anaesthesia_start', label: 'Anaesthesia start' },
  { id: 'incision', label: 'Incision (knife to skin)' },
  { id: 'closure', label: 'Closure complete' },
  { id: 'anaesthesia_end', label: 'Anaesthesia end' },
  { id: 'out_of_theatre', label: 'Out of theatre (to recovery)' },
]

export const COUNT_ITEMS = ['Swabs', 'Instruments', 'Needles / sharps']

const minutes = (a, b) => (a && b ? Math.max(0, Math.round((Date.parse(b) - Date.parse(a)) / 60000)) : null)

export function milestoneTime(surgery, id) {
  return surgery?.milestones?.[id]?.at || null
}

// Durations worked out from the taps, so nobody has to add them up.
export function durations(surgery) {
  const t = (id) => milestoneTime(surgery, id)
  return {
    theatre: minutes(t('in_theatre'), t('out_of_theatre')),
    anaesthesia: minutes(t('anaesthesia_start'), t('anaesthesia_end')),
    surgery: minutes(t('incision'), t('closure')),
  }
}

export function formatMinutes(m) {
  if (m == null) return '-'
  return m >= 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m} min`
}

export function nextMilestone(surgery) {
  return MILESTONES.find((m) => !milestoneTime(surgery, m.id)) || null
}

export const checklistDone = (done = {}, items = []) => items.every((i) => done[i.id])
export const checklistCount = (done = {}, items = []) => items.filter((i) => done[i.id]).length

export function countsBalance(counts = {}) {
  return COUNT_ITEMS.every((name) => {
    const c = counts[name]
    return !c || c.before === '' || c.before == null || Number(c.before) === Number(c.after)
  })
}

// What stops the case moving to the next stage. Empty list = may move.
export function stageBlockers(surgery, to) {
  const s = surgery || {}
  const out = []
  if (to === 'pre_op' && !s.scheduledAt) out.push('Set a date and time for the operation.')
  if (to === 'in_theatre') {
    if (!checklistDone(s.preOp, PRE_OP_CHECKS)) out.push('Finish the pre-op checklist.')
  }
  if (to === 'recovery') {
    if (!checklistDone(s.who?.sign_in, WHO_CHECKS.sign_in.items)) out.push('Complete the WHO sign in.')
    if (!checklistDone(s.who?.time_out, WHO_CHECKS.time_out.items)) out.push('Complete the WHO time out.')
    if (!checklistDone(s.who?.sign_out, WHO_CHECKS.sign_out.items)) out.push('Complete the WHO sign out.')
    if (!milestoneTime(s, 'out_of_theatre')) out.push('Record when the patient left theatre.')
    if (!countsBalance(s.counts)) out.push('Swab/instrument counts do not match. Recount and record the action taken.')
    if (!String(s.opNote?.procedure || '').trim()) out.push('Write the operation note (procedure performed).')
  }
  if (to === 'completed') {
    if (!s.recovery?.dischargedAt) out.push('Record discharge from recovery (Aldrete score and destination).')
  }
  return out
}

const NEXT = { booked: 'pre_op', pre_op: 'in_theatre', in_theatre: 'recovery', recovery: 'completed' }
export const nextStage = (status) => NEXT[status] || null

// Plain-language guide for whoever has the case now.
export function stageGuide(surgery) {
  switch (surgery?.status) {
    case 'booked': return { who: 'Surgeon / theatre desk', text: 'Confirm date, theatre and team. The fee is already on the patient\'s bill, so Cashier can take a deposit. Move to Pre-op on the day.' }
    case 'pre_op': return { who: 'Ward or pre-op nurse', text: 'Tick each pre-op check as you do it. The case cannot enter theatre until every check is done.' }
    case 'in_theatre': return { who: 'Scrub / circulating nurse', text: 'Do the WHO sign in, time out and sign out. Tap each time as it happens. Log events and add every item used, which goes straight onto the bill. Count swabs before and after.' }
    case 'recovery': return { who: 'Recovery nurse', text: 'Record observations every 15 minutes. When the Aldrete score is 9 or more, discharge to the ward or home.' }
    case 'completed': return { who: 'Ward team', text: 'Follow the post-op orders. The review date shows on the surgeon\'s reminders.' }
    default: return { who: '', text: '' }
  }
}

// Fees put on the visit bill when the case is booked (naira). Type 'surgery' is zero-rated.
export function bookingCharges(surgery, fees = {}) {
  return [
    ['surgeon', `Surgeon's fee: ${surgery.procedure}`, fees.surgeon],
    ['theatre', 'Theatre fee', fees.theatre],
    ['anaesthesia', `Anaesthesia (${surgery.anaesthesia || 'as planned'})`, fees.anaesthesia],
  ].filter(([, , amount]) => Number(amount) > 0)
    .map(([part, label, amount]) => ({ type: 'surgery', part, label, qty: 1, unitPrice: Number(amount), surgeryId: surgery.id }))
}

export function aldreteTotal(score = {}) {
  return ['activity', 'respiration', 'circulation', 'consciousness', 'oxygen'].reduce((sum, k) => sum + (Number(score[k]) || 0), 0)
}

// Reminders for doctors and nurses, worked out from the cases themselves.
export function surgeryReminders(surgeries = [], now = Date.now()) {
  const out = []
  const hour = 3600000
  for (const s of surgeries) {
    if (s.status === 'cancelled') continue
    const at = Date.parse(s.scheduledAt || '')
    const who = `${s.patientName} · ${s.procedure}`
    if (['booked', 'pre_op'].includes(s.status) && at) {
      if (at < now) out.push({ id: `${s.id}:late`, surgeryId: s.id, tone: 'critical', text: `${who}: scheduled time has passed and the patient is not in theatre.` })
      else if (at - now <= 24 * hour) {
        out.push({ id: `${s.id}:soon`, surgeryId: s.id, tone: 'pending', text: `${who}: theatre at ${new Date(at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Lagos' })}${at - now > 12 * hour ? ' tomorrow' : ''}.` })
        if (!s.preOp?.fasting) out.push({ id: `${s.id}:fast`, surgeryId: s.id, tone: 'pending', text: `${who}: confirm nil by mouth before surgery.` })
        if (!s.preOp?.consent) out.push({ id: `${s.id}:consent`, surgeryId: s.id, tone: 'pending', text: `${who}: consent not signed yet.` })
      }
    }
    if (s.status === 'recovery') {
      const last = (s.recovery?.obs || []).at(-1)?.at || milestoneTime(s, 'out_of_theatre')
      if (last && now - Date.parse(last) >= 15 * 60000) out.push({ id: `${s.id}:obs`, surgeryId: s.id, tone: 'critical', text: `${who}: recovery observations are due.` })
    }
    if (s.status === 'completed' && s.opNote?.reviewOn) {
      const review = Date.parse(s.opNote.reviewOn)
      if (review && review - now <= 24 * hour && review - now > -7 * 24 * hour) out.push({ id: `${s.id}:review`, surgeryId: s.id, tone: 'info', text: `${who}: post-op review due ${s.opNote.reviewOn}.` })
    }
  }
  return out
}

// Past surgeries for the patient record (the shareable past surgical history).
export function pastSurgeries(surgeries = [], patientId) {
  return surgeries
    .filter((s) => s.patientId === patientId && s.status === 'completed')
    .sort((a, b) => String(b.scheduledAt).localeCompare(String(a.scheduledAt)))
    .map((s) => ({ id: s.id, date: String(milestoneTime(s, 'incision') || s.scheduledAt || '').slice(0, 10), procedure: s.opNote?.procedure || s.procedure, surgeon: s.surgeonName, complications: s.opNote?.complications || '' }))
}
