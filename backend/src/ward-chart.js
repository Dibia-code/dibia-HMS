import {vitalSettings,requireVitals} from './vital-safety.js'
const minute = 60_000
const day = 1440 * minute
export const outcomes = ['given', 'held', 'refused', 'omitted']
// Ward nursing notes: everything that happened to the patient during the shift.
// Structured vital signs (optional on an observation). Plausible human limits only;
// clinical judgement stays with the nurse.
const VITAL_LIMITS = {
  ...vitalSettings.adult, weight: [0.3, 400], urine: [0, 10000], pain: [0, 10], glucose: [0.5, 50],
  gcsEye: [1, 4], gcsVerbal: [1, 5], gcsMotor: [1, 6], pupilLeft: [1, 9], pupilRight: [1, 9],
}
const PUPIL_REACTIONS = ['brisk', 'sluggish', 'fixed']
function vitalSigns(input) {
  if (!input || typeof input !== 'object') return null
  const out = {}
  for (const [key, [min, max]] of Object.entries(VITAL_LIMITS)) {
    const raw = input[key]
    if (raw === undefined || raw === null || raw === '') continue
    const n = Number(raw)
    requireValue(Number.isFinite(n) && n >= min && n <= max, `Check the ${key} value (${min}–${max}).`)
    out[key] = n
  }
  if (input.stool !== undefined && input.stool !== '') out.stool = content(String(input.stool), 'stool', 100)
  // ACVPU and supplemental oxygen, for the NEWS2 early warning score.
  if (input.consciousness !== undefined && input.consciousness !== '') {
    requireValue(['A', 'C', 'V', 'P', 'U'].includes(input.consciousness), 'Consciousness must be A, C, V, P or U.')
    out.consciousness = input.consciousness
  }
  if (input.onOxygen === true) out.onOxygen = true
  for (const key of ['pupilLeftReaction', 'pupilRightReaction']) {
    if (input[key] === undefined || input[key] === '') continue
    requireValue(PUPIL_REACTIONS.includes(input[key]), 'Pupil reaction must be brisk, sluggish or fixed.')
    out[key] = input[key]
  }
  return Object.keys(out).length ? out : null
}
function describeVitals(v) {
  if (!v) return ''
  return [
    v.temperature != null && `Temp ${v.temperature} °C`, v.pulse != null && `Pulse ${v.pulse}/min`,
    v.respiratoryRate != null && `Resp ${v.respiratoryRate}/min`, v.systolic != null && `BP ${v.systolic}/${v.diastolic ?? '?'} mmHg`,
    v.oxygen != null && `SpO₂ ${v.oxygen}%`, v.pain != null && `Pain ${v.pain}/10`, v.glucose != null && `Glucose ${v.glucose} mmol/L`,
    v.weight != null && `Weight ${v.weight} kg`, v.urine != null && `Urine ${v.urine} ml`, v.stool && `Stool ${v.stool}`,
    v.consciousness && v.consciousness !== 'A' && `ACVPU ${v.consciousness}`, v.onOxygen && 'On oxygen',
    v.gcsEye && v.gcsVerbal && v.gcsMotor && `GCS ${v.gcsEye + v.gcsVerbal + v.gcsMotor}/15 (E${v.gcsEye} V${v.gcsVerbal} M${v.gcsMotor})`,
    (v.pupilLeft || v.pupilRight) && `Pupils L ${v.pupilLeft ?? '?'} mm ${v.pupilLeftReaction || ''} R ${v.pupilRight ?? '?'} mm ${v.pupilRightReaction || ''}`.replace(/\s+/g, ' ').trim(),
  ].filter(Boolean).join(' · ')
}
// Nursing admission assessment (Parklane Nursing Process Form, functional health patterns).
export const ASSESSMENT_KEYS = ['arrival', 'skin', 'inspection', 'elimination', 'activity', 'sleep', 'communication',
  'selfImage', 'selfCare', 'relationships', 'sexuality', 'coping', 'values', 'other', 'diagnoses']
function textFields(input, keys, label) {
  const out = {}
  for (const key of keys) {
    const value = input?.[key]
    if (typeof value === 'string' && value.trim()) out[key] = content(value, key, 2000)
  }
  requireValue(Object.keys(out).length, `Enter ${label}.`)
  return out
}
// Partograph (modified WHO): one reading per entry; every value optional but at least one.
const PARTOGRAPH_LIMITS = { fhr: [50, 220], cervix: [0, 10], descent: [0, 5], contractions: [0, 6], contractionSeconds: [0, 120],
  pulse: [30, 200], systolic: [50, 260], diastolic: [30, 180], temperature: [33, 43], oxytocin: [0, 100], urineVolume: [0, 3000] }
const LCG_CODES = { companion: ['Y', 'N', 'D'], painRelief: ['Y', 'N', 'D'], oralFluid: ['Y', 'N', 'D'], posture: ['SP', 'MO'],
  fhrDecel: ['N', 'E', 'L', 'V'], fetalPosition: ['A', 'P', 'T'], caput: ['0', '+', '++', '+++'] }
function partographReading(input) {
  const out = {}
  for (const [key, [min, max]] of Object.entries(PARTOGRAPH_LIMITS)) {
    const raw = input?.[key]
    if (raw === undefined || raw === null || raw === '') continue
    const n = Number(raw)
    requireValue(Number.isFinite(n) && n >= min && n <= max, `Check the ${key} value (${min}–${max}).`)
    out[key] = n
  }
  for (const key of ['liquor', 'moulding', 'urineProtein', 'urineAcetone', 'drugs', 'assessment', 'plan']) {
    if (typeof input?.[key] === 'string' && input[key].trim()) out[key] = content(input[key], key, key === 'assessment' || key === 'plan' ? 2000 : 500)
  }
  // WHO Labour Care Guide codes (Y yes, N no, D declined; posture SP supine, MO mobile; deceleration N/E/L/V; position A/P/T).
  for (const [key, allowed] of Object.entries(LCG_CODES)) {
    const raw = input?.[key]
    if (raw === undefined || raw === null || raw === '') continue
    requireValue(allowed.includes(raw), `Check the ${key} value.`)
    out[key] = raw
  }
  requireValue(Object.keys(out).length, 'Enter at least one partograph value.')
  return out
}
function labourStart(start) {
  return { gravida: Number(start.gravida) || null, para: Number(start.para) || 0,
    ...(start.method === 'lcg' || start.method === 'who' ? { method: start.method } : {}),
    membranesRupturedAt: start.membranesRupturedAt ? timestamp(start.membranesRupturedAt) : null }
}

export const NURSING_NOTE_CATEGORIES = ['Patient condition', 'Care given', 'Wound or dressing', 'Intake and output', 'Procedure or line', 'Family and communication', 'Incident or fall', 'Doctor informed', 'Other']

function fail(message, status = 400) {
  throw Object.assign(new Error(message), { status })
}

function requireValue(value, message) {
  if (!value) fail(message)
  return value
}

function content(value, label, max = 500) {
  const result = typeof value === 'string' ? value.trim() : ''
  return requireValue(result.length <= max && result, `Enter ${label} (up to ${max} characters).`)
}

const wholeSecond = (value) => Math.floor(Date.parse(value) / 1000) * 1000

function timestamp(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|\+01:00)$/.test(value)) fail('Enter a valid time.')
  const time = Date.parse(value)
  const date = new Date(value.slice(0, 10) + 'T00:00:00Z')
  if (!Number.isFinite(time) || !Number.isFinite(date.valueOf()) ||
      date.toISOString().slice(0, 10) !== value.slice(0, 10)) fail('Enter a valid time.')
  return new Date(time).toISOString()
}

export function isAdmission(visit) {
  return visit?.type === 'inpatient' && Number.isFinite(Date.parse(visit.admission?.admittedAt))
}

export function isCurrentAdmission(visit) {
  return isAdmission(visit) && !visit.deleted && visit.status !== 'closed' && !visit.admission.dischargedAt
}

export function dutyOf(events, now) {
  const duty = events.findLast((event) => event.kind === 'duty')
  return duty && Date.parse(duty.start) <= now && now < Date.parse(duty.end) ? duty : null
}

// Who may hold ward duty. Registered nurses with a verified licence always may. Many Nigerian
// facilities have no RN on a shift, so unless the facility chooses "RN only" (wardCover: 'rn_only'),
// doctors and nursing-support staff (nurse accounts without a verified licence: auxiliary nurses,
// CHEWs) may also cover. Every entry records which kind of cover wrote it.
export const COVER_LABELS = { rn: 'Registered nurse', doctor: 'Doctor (ward cover)', support: 'Nursing support' }

// staff: [{ id, roles, verified }]. policy: 'flexible' (default) or 'rn_only'.
export function buildCoverKinds(staff, policy = 'flexible') {
  const kinds = new Map()
  for (const person of staff) {
    if (person.roles?.includes('nurse') && person.verified) kinds.set(person.id, 'rn')
    else if (policy === 'rn_only') continue
    else if (person.roles?.includes('doctor')) kinds.set(person.id, 'doctor')
    else if (person.roles?.includes('nurse')) kinds.set(person.id, 'support')
  }
  return kinds
}

// Neither an auxiliary designation nor a missing RN grants nursing duty.
export function nursingRoster(staff, staffing) {
  return staffing === 'no_rn' ? new Map() : buildCoverKinds(staff, 'rn_only')
}

export function assignedWard(scope, visit) {
  const ward = scope.wards.find(w => w.name.trim().toLowerCase() === visit.admission?.ward?.trim().toLowerCase())
  const members = new Set([ward?.leadId, ...(ward?.memberIds || [])])
  const actor = { ...scope.actor, desk: scope.actor.desk && members.has(scope.actor.id) }
  const coverKinds = new Map([...scope.coverKinds].filter(([id]) => members.has(id)))
  return { ...scope, actor, coverKinds, visit }
}

export function coverKinds({ eligibleIds, coverKinds: kinds }) {
  return kinds || new Map([...(eligibleIds || [])].map((id) => [id, 'rn']))
}

export function wardAccess({ visit, events, actor, eligibleIds, coverKinds: kinds, now }) {
  const cover = coverKinds({ eligibleIds, coverKinds: kinds })
  const recordedDuty = dutyOf(events, now)
  const duty = recordedDuty?.ward === visit.admission?.ward ? recordedDuty : null
  const offer = events.findLast((event) => event.kind === 'offer')
  const inBranch = Boolean(actor.branchId && visit.branchId === actor.branchId)
  const active = isCurrentAdmission(visit)
  // Ward rounds: any doctor at the branch may review a current admission (the rounding or on-call
  // doctor is often not the admitting doctor). Every entry is signed by its author. After
  // discharge only the responsible doctor keeps access.
  const assignedDoctor = [actor.id, ...(actor.staffIds || [])].includes(visit.route?.doctorId || visit.clinicianId)
  const doctor = inBranch && actor.roles.includes('doctor') && (active || assignedDoctor)
  const covered = active && Boolean(duty && cover.has(duty.staffId))
  const nurse = active && inBranch && covered && duty.staffId === actor.id
  const incoming = active && inBranch && cover.has(actor.id) && offer?.staffId === actor.id && offer.ward === visit.admission?.ward &&
    Date.parse(offer.start) <= now && now < Date.parse(offer.end) &&
    !events.some((entry) => entry.kind === 'duty' && entry.offerId === offer.id)
  const desk = active && inBranch && actor.desk
  const manager = active && inBranch && actor.manager
  // On a coverage gap, anyone permitted to cover may take duty themselves (no RN needed to hand over).
  const canTakeDuty = active && inBranch && !covered && Boolean(visit.admission?.ward) && cover.has(actor.id)
  const coverKind = nurse ? cover.get(actor.id) : null
  return { doctor, nurse, incoming, desk, manager, covered, duty, offer, canTakeDuty, coverKind, actorCover: cover.get(actor.id) || null }
}

export function activeOrders(events) {
  return events.filter((entry) => entry.kind === 'order').map((order) => ({
    ...order,
    state: events.findLast((entry) => entry.kind === 'order-state' && entry.orderId === order.id)?.state || 'active',
  }))
}

export function wardChart(visit, events, access) {
  const { doctor, nurse, incoming, desk, manager, covered, canTakeDuty, coverKind, actorCover } = access
  const clinical = doctor || nurse
  const shownEvents = clinical ? events : events
    .filter((entry) => ['duty', 'offer', 'escalation', 'support-note'].includes(entry.kind))
    .map((entry) => entry.kind === 'offer' && !incoming ? { ...entry, note: undefined } : entry)
  return {
    id: visit.id, name: visit.patientName, identifier: visit.dibiaId || visit.patientId,
    visitNo: visit.visitNo, current: isCurrentAdmission(visit),
    admission: { admittedAt: visit.admission.admittedAt, ward: visit.admission.ward, bed: visit.admission.bed,
      decisionBy: clinical ? visit.admission.decisionBy : undefined },
    age:clinical ? visit.age : undefined, pregnant:clinical ? visit.pregnant : undefined,
    allergies: clinical ? visit.allergies : undefined,
    sex: clinical ? visit.sex : undefined,
    initialObservation: clinical ? visit.vitals : undefined,
    events: shownEvents,
    access: { doctor, nurse, incoming, desk, manager, covered, canTakeDuty: Boolean(canTakeDuty), coverKind: coverKind || null, actorCover: actorCover || null },
  }
}

export function chartEvent({ request, actor, visit, events, eligibleIds, coverKinds: kinds, now, medicationEnabled }) {
  const cover = coverKinds({ eligibleIds, coverKinds: kinds })
  const { doctor, nurse, incoming, desk, manager, covered, duty, offer, canTakeDuty } = wardAccess({ visit, events, actor, eligibleIds, coverKinds: cover, now })
  const { kind, id } = request
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id || '')) fail('Invalid request identifier.')
  if (!(doctor || nurse || incoming || desk || manager || canTakeDuty)) fail('Current patient assignment is required.', 403)
  const prior = events.find((event) => event.id === id)
  if (prior) {
    if (prior.actorId !== actor.id || (prior.requestKind || prior.kind) !== kind) fail('Request identifier is in use.', 409)
    return prior
  }
  if (!isCurrentAdmission(visit)) fail('This admission is closed.', 409)
  const at = new Date(now).toISOString()
  const onDutyRole = COVER_LABELS[cover.get(actor.id)] || COVER_LABELS.rn
  const authorRole = nurse || incoming ? onDutyRole : doctor ? 'Doctor' : desk ? 'Ward support' : 'Duty manager'
  const stamp = { id, kind, actorId: actor.id, author: actor.name, authorRole, enteredAt: at }
  const permitted = (allowed) => { if (!allowed) fail('Your current duty and role do not permit this action.', 403) }
  const actual = () => {
    const time = timestamp(request.actualAt)
    const ms = Date.parse(time)
    if (ms > now || ms < wholeSecond(visit.admission.admittedAt)) fail('Actual time must fall between admission and now.')
    if (nurse && !doctor && ms < wholeSecond(duty.start)) fail('Actual time precedes your confirmed duty.')
    return time
  }

  switch (kind) {
    case 'offer': {
      permitted(manager || nurse)
      const start = timestamp(request.start)
      const end = timestamp(request.end)
      requireValue(Date.parse(end) > Math.max(now, Date.parse(start)), 'Enter a shift end after its start and the current time.')
      requireValue(cover.has(request.staffId), 'Select a staff member who may cover the ward in this branch.')
      requireValue(visit.admission.ward, 'Record the ward placement before offering nursing duty.')
      return { ...stamp, ward: visit.admission.ward, staffId: request.staffId, coverKind: cover.get(request.staffId), start, end, note: content(request.note, 'handover instructions') }
    }
    case 'duty':
      permitted(incoming && offer.id === request.offerId)
      return { ...stamp, ward: offer.ward, staffId: actor.id, coverKind: cover.get(actor.id), start: at, end: offer.end, offerId: offer.id }
    case 'take-duty': {
      permitted(canTakeDuty)
      const end = timestamp(request.end)
      requireValue(Date.parse(end) > now && Date.parse(end) - now <= day, 'Enter a shift end within the next 24 hours.')
      const kind = cover.get(actor.id)
      // Nursing support works under a named supervising doctor or nurse.
      const supervisor = kind === 'support' ? content(request.supervisor, 'the supervising doctor or nurse') : undefined
      return { ...stamp, authorRole: onDutyRole, kind: 'duty', requestKind: 'take-duty', ward: visit.admission.ward, staffId: actor.id, coverKind: kind,
        start: at, end, supervisor, note: request.note ? content(request.note, 'notes') : undefined }
    }
    case 'escalation':
      permitted(!covered && (desk || manager || doctor))
      return { ...stamp, note: content(request.note, 'the duty lead contacted and action taken') }
    case 'support-note':
      permitted(desk)
      return { ...stamp, note: content(request.note, 'a placement or operational update') }
    case 'observation': {
      permitted(nurse || doctor)
      const vitals = vitalSigns(request.vitals)
      if (vitals) {
        try {
          const flags = requireVitals(request.vitals,visit.age)
          if (flags.length) Object.assign(vitals,{flags,confirmed:true,reason:content(request.vitals.reason,'reason')})
        } catch (error) { fail(error.message) }
      }
      const values = typeof request.values === 'string' && request.values.trim() ? request.values : describeVitals(vitals)
      return { ...stamp, actualAt: actual(), values: content(values, 'observations with units and missing values', 2000), ...(vitals ? { vitals } : {}) }
    }
    case 'assessment':
      permitted(nurse || doctor)
      return { ...stamp, actualAt: actual(), sections: textFields(request.sections, ASSESSMENT_KEYS, 'at least one part of the admission assessment') }
    case 'care-plan':
      permitted(nurse || doctor)
      return { ...stamp, actualAt: actual(), diagnosis: content(request.diagnosis, 'the nursing diagnosis', 1000),
        objectives: content(request.objectives, 'the objectives (expected outcome)', 1000), orders: content(request.orders, 'the nursing orders', 2000) }
    case 'partograph': {
      permitted(nurse || doctor)
      requireValue(visit.pregnant===true || visit.admission?.pregnant===true, "Confirm pregnancy before using the labour chart.")
      const reading = partographReading(request.reading)
      return { ...stamp, actualAt: actual(), reading, ...(request.start ? { start: labourStart(request.start) } : {}) }
    }
    case 'nursing-note':
      permitted(nurse || doctor)
      requireValue(NURSING_NOTE_CATEGORIES.includes(request.category), 'Choose what the note is about.')
      return { ...stamp, actualAt: actual(), category: request.category, note: content(request.note, 'what happened, what you did and how the patient responded', 2000) }
    case 'reconciliation':
      permitted(nurse || doctor)
      return { ...stamp, actualAt: actual(), medicine: content(request.medicine, 'medicine and strength'),
        verifiedSupply: request.verifiedSupply === true,
        note: content(request.note, 'reported regimen, source and verification or follow-up', 2000) }
    case 'addendum': {
      permitted(nurse || doctor)
      const original = events.find((entry) => entry.id === request.targetId && ['observation', 'administration', 'reconciliation', 'nursing-note', 'assessment', 'care-plan', 'partograph'].includes(entry.kind))
      requireValue(original, 'Select a signed clinical entry.')
      return { ...stamp, targetId: original.id, note: content(request.note, 'the clarification or correction', 2000) }
    }
    case 'order': {
      permitted(doctor && medicationEnabled)
      const mode = request.mode
      requireValue(['scheduled', 'once', 'prn'].includes(mode), 'Select the order type.')
      const dose = content(request.dose, 'dose with units')
      const timing = {}
      if (mode === 'prn') {
        timing.indication = content(request.indication, 'PRN indication')
        timing.interval = Number(request.interval)
        timing.maxDoses = Number(request.maxDoses)
        requireValue(Number.isSafeInteger(timing.interval) && timing.interval > 0 &&
          Number.isSafeInteger(timing.maxDoses) && timing.maxDoses > 0, 'Enter a minimum interval and maximum doses per 24 hours.')
      } else {
        requireValue(Array.isArray(request.times) && request.times.length > 0 && request.times.length <= 100, 'Enter up to 100 explicit WAT due times.')
        timing.times = [...new Set(request.times.map(timestamp))].sort()
        requireValue((mode !== 'once' || timing.times.length === 1) && timing.times.every((time) => Date.parse(time) >= Math.floor(now / minute) * minute), 'Enter current or future due times.')
        timing.earlyMinutes = Number(request.earlyMinutes)
        timing.dueMinutes = Number(request.dueMinutes)
        requireValue([timing.earlyMinutes, timing.dueMinutes].every((value) => Number.isSafeInteger(value) && value >= 0 && value <= 1440), 'Enter early and overdue windows in minutes.')
        requireValue(timing.times.every((time, i) => i === 0 || Date.parse(time) - Date.parse(timing.times[i - 1]) > (timing.earlyMinutes + timing.dueMinutes) * minute), 'Scheduled windows must not overlap.')
      }
      requireValue(['hospital', 'patient'].includes(request.source), 'Select the authorised supply source.')
      if (request.source === 'patient') requireValue(events.some((event) =>
        event.kind === 'reconciliation' && event.verifiedSupply && event.id === request.reconciliationId), 'Link a reconciliation record before authorising patient-brought supply.')
      return { ...stamp, mode, dose, medicine: content(request.medicine, 'medicine and strength'),
        route: content(request.route, 'route'), source: request.source, reconciliationId: request.source === 'patient' ? request.reconciliationId : null, ...timing }
    }
    case 'order-state': {
      permitted(doctor && medicationEnabled)
      const order = activeOrders(events).find((entry) => entry.id === request.orderId)
      requireValue(order && order.state !== 'stopped' && order.state !== request.state && ['active', 'held', 'stopped'].includes(request.state), 'Invalid order state change.')
      return { ...stamp, orderId: order.id, state: request.state, note: content(request.note, 'the reason') }
    }
    case 'administration': {
      permitted(nurse && medicationEnabled)
      const order = activeOrders(events).find((entry) => entry.id === request.orderId)
      requireValue(order && outcomes.includes(request.outcome), 'Select a valid order and outcome.')
      const actualAt = actual()
      const ms = Date.parse(actualAt)
      if (ms < wholeSecond(order.enteredAt)) fail('Actual time precedes the signed order.')
      const given = request.outcome === 'given'
      if (given && order.state !== 'active') fail('This order is no longer active. Contact the prescriber.', 409)
      let occurrence = null
      let dueAt = null
      if (order.mode === 'prn') {
        requireValue(request.outcome !== 'omitted', 'PRN orders do not have scheduled omissions.')
        if (given) {
          const doses = events.filter((event) => event.kind === 'administration' && event.orderId === order.id && event.outcome === 'given')
            .map((event) => Date.parse(event.actualAt))
          requireValue(doses.every((time) => Math.abs(ms - time) >= order.interval * minute), 'PRN minimum interval has not elapsed. Review the chart.')
          const all = [...doses, ms]
          requireValue(all.every((end) => all.filter((time) => time > end - day && time <= end).length <= order.maxDoses), 'PRN maximum doses per 24 hours would be exceeded.')
        }
      } else {
        dueAt = timestamp(request.dueAt)
        requireValue(order.times.includes(dueAt), 'Select a scheduled occurrence.')
        occurrence = `${order.id}/${dueAt}`
        if (events.some((event) => event.occurrence === occurrence)) fail('This dose already has a recorded outcome. Refresh the chart.', 409)
        const due = Date.parse(dueAt)
        requireValue(ms >= due - order.earlyMinutes * minute, 'This dose is outside its early administration window.')
        if (given && ms > due + order.dueMinutes * minute) content(request.note, 'reason for the late administration')
      }
      const note = given && order.mode !== 'prn' && !String(request.note || '').trim() ? '' : content(request.note, given ? 'indication or timing explanation' : 'an outcome reason')
      return { ...stamp, orderId: order.id, outcome: request.outcome, note, actualAt, dueAt, occurrence }
    }
    default:
      fail('Unknown ward chart action.')
  }
}
