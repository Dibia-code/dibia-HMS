const minute = 60_000
const day = 24 * 60 * minute
const wat = new Intl.DateTimeFormat('en-NG', {
  timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short', hour12: false,
})

export const formatWAT = (value) => value && Number.isFinite(Date.parse(value)) ? wat.format(new Date(value)) + ' WAT' : 'Time unavailable'
export const watInput = (now = Date.now()) => new Date(now + 60 * minute).toISOString().slice(0, 16)

export function doseState(order, dueAt, outcome, now) {
  if (outcome) return outcome.outcome
  if (order.state !== 'active') return order.state
  if (now > Date.parse(dueAt) + order.dueMinutes * minute) return 'overdue'
  if (now >= Date.parse(dueAt)) return 'due'
  return 'upcoming'
}

export function countdown(dueAt, now) {
  const difference = Date.parse(dueAt) - now
  const remaining = Math.ceil(Math.abs(difference) / minute)
  if (!remaining) return 'Due now'
  const time = remaining >= 60 ? `${Math.floor(remaining / 60)}h ${remaining % 60}m` : `${remaining}m`
  return difference < 0 ? `${time} since due` : `Due in ${time}`
}

export function dueReminderKeys(charts, ordersOf, now) {
  return charts.filter((chart) => chart.access.nurse).flatMap((chart) => ordersOf(chart.events)
    .filter((order) => order.state === 'active').flatMap((order) => (order.times || []).flatMap((time) => {
      const occurrence = order.id + '/' + time
      if (Date.parse(time) > now || now - Date.parse(time) >= 7 * 86400000 || chart.events.some((event) => event.occurrence === occurrence)) return []
      return [occurrence]
    })))
}

export async function deliverWardReminders({ storage, key, ids, show, now }) {
  const history = JSON.parse(storage.getItem(key) || '{}')
  const recent = Object.fromEntries(Object.entries(history).filter(([, at]) => now - at < 7 * 86400000))
  const pending = ids.filter((id) => !(id in recent))
  if (!pending.length) return
  await show()
  for (const id of pending) recent[id] = now
  storage.setItem(key, JSON.stringify(recent))
}

export const fromWAT = (value) => value ? value + '+01:00' : undefined

export const authorAt = (entry) => `${entry.author}${entry.authorRole ? ' · ' + entry.authorRole : ''} · entered ${formatWAT(entry.enteredAt)}`

export function medicationRows(orders, events, now) {
  const records = new Map(events.filter((event) => event.occurrence).map((event) => [event.occurrence, event]))
  return orders.flatMap((order) => (order.times || []).map((dueAt) => {
    const key = order.id + '/' + dueAt
    const record = records.get(key)
    return { key, order, record, dueAt, state: doseState(order, dueAt, record, now) }
  })).sort((left, right) => left.dueAt.localeCompare(right.dueAt))
}

export function prnNextTime(order, history, now) {
  const given = history.filter((entry) => entry.outcome === 'given')
    .map((entry) => Date.parse(entry.actualAt)).sort((left, right) => right - left)
  const byInterval = given.length ? given[0] + order.interval * minute : now
  const byDailyLimit = given.length >= order.maxDoses ? given[order.maxDoses - 1] + day : now
  return Math.max(byInterval, byDailyLimit)
}

// "This shift so far", built from what is already on the chart so the nurse
// does not have to retype it for handover.
export function shiftSummary(events = [], since) {
  const from = Date.parse(since || 0) || 0
  const inShift = events.filter((entry) => Date.parse(entry.actualAt || entry.enteredAt || 0) >= from)
  const given = inShift.filter((entry) => entry.kind === 'administration')
  const count = (outcome) => given.filter((entry) => entry.outcome === outcome).length
  const notes = inShift.filter((entry) => entry.kind === 'nursing-note')
  const lines = []
  const obs = inShift.filter((entry) => entry.kind === 'observation')
  if (obs.length) lines.push(`${obs.length} set${obs.length > 1 ? 's' : ''} of observations; last: ${obs.at(-1).values}`)
  if (given.length) lines.push(`Medicines: ${count('given')} given${count('held') ? `, ${count('held')} held` : ''}${count('refused') ? `, ${count('refused')} refused` : ''}${count('omitted') ? `, ${count('omitted')} omitted` : ''}`)
  const incidents = notes.filter((entry) => ['Incident or fall', 'Doctor informed'].includes(entry.category))
  if (incidents.length) lines.push(`Needs attention: ${incidents.map((entry) => `${entry.category}: ${entry.note}`).join('; ')}`)
  for (const entry of notes.filter((item) => !incidents.includes(item)).slice(-4)) lines.push(`${entry.category}: ${entry.note}`)
  return lines
}
