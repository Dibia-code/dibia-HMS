// Shared transition rules. Only the server supplies identity, clock and environment for hosted records.
export const admin = 'facility_admin',
  doctor = 'doctor',
  lab = 'laboratory_technician',
  nurse = 'nurse',
  manager = 'general_manager'
export const clinical = [27, 28, 29, 30, 31, 32, 33, 37]
export const label = 'Not yet clinically reviewed'
export const day = (t) => new Date(t + 3600000).toISOString().slice(0, 10)
export function requireThat(condition, message) {
  if (!condition) throw Object.assign(new Error(message), { department: true })
}
export function checkReview(req, actor, now) {
  requireThat(actor.roles.includes(admin), 'Facility administrator required')
  if (req.op === 'disable') return { enabled: false }
  const { name, role, date, decisions } = req.fields || {}
  requireThat(
    [name, role, decisions].every(
      (x) => typeof x === 'string' && x.trim().length >= 2 && x.length <= 1500,
    ),
    'Reviewer name, role and decisions required',
  )
  requireThat(
    validDate(date) && date <= day(now) && req.fields.approved === 'Approved',
    'Record a dated approval before activation',
  )
  return { enabled: true, name, role, date, decisions, by: actor.id, at: now }
}
export function openFor(id, review, training) {
  return (
    training === true ||
    !clinical.includes(id) ||
    (review?.enabled === true &&
      [review.name, review.role, review.decisions].every(
        (x) => typeof x === 'string' && x.trim().length >= 2,
      ) &&
      validDate(review.date) &&
      !!review.by &&
      Number.isFinite(review.at))
  )
}
function validDate(x) {
  return (
    typeof x === 'string' &&
    /^\d{4}-\d\d-\d\d$/.test(x) &&
    Number.isFinite(Date.parse(x)) &&
    new Date(x).toISOString().slice(0, 10) === x
  )
}
export function action(
  title,
  from,
  to,
  roles,
  fields = {},
  guard = () => ({}),
) {
  return { title, from: from.split('|'), to, roles, fields, guard }
}
export function allowed(step, actor) {
  return (
    step.roles.some((role) => actor.roles.includes(role)) &&
    !actor.denied?.includes('department.write')
  )
}
export function transition(mod, current, req, actor, now, others = []) {
  const step = mod.steps.find((s) => s.title === req.op)
  requireThat(
    step && allowed(step, actor) && actor.id,
    'Not authorised for this action',
  )
  requireThat(
    typeof req.ref === 'string' && /^[A-Z0-9][A-Z0-9_-]{1,47}$/.test(req.ref),
    'Use a unique reference of 2–48 uppercase letters, numbers or dashes',
  )
  requireThat(
    req.version === (current?.version ?? 0) &&
      step.from.includes(current?.status ?? 'new'),
    'Record changed or action out of order. Refresh first.',
  )
  const fields = {}
  for (const [key, kind] of Object.entries(step.fields)) {
    const raw = req.fields?.[key]
    requireThat(
      typeof raw === 'string' && raw.trim() && raw.length <= 1500,
      'Missing or invalid ' + key,
    )
    const value = raw.trim()
    if (Array.isArray(kind)) requireThat(kind.includes(value), 'Invalid ' + key)
    if (kind === 'time')
      requireThat(/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(value), 'Invalid time')
    if (kind === 'date') requireThat(validDate(value), 'Invalid date')
    if (kind === 'number')
      requireThat(
        /^\d{1,9}(\.\d{1,2})?$/.test(value),
        'Invalid amount or measurement',
      )
    if (kind === 'id')
      requireThat(/^[A-Za-z0-9_-]{1,100}$/.test(value), 'Invalid identifier')
    fields[key] = value
  }
  const old = current?.data || {}
  const extra = step.guard(old, fields, actor, now, others, req.ref) || {}
  const status = extra.next || step.to
  const { next, ...derived } = extra
  return {
    ref: req.ref,
    status,
    version: req.version + 1,
    data: { ...old, ...fields, ...derived },
    history: [
      ...(current?.history || []),
      { actor: actor.id, at: now, action: req.op, fields, status },
    ],
  }
}
