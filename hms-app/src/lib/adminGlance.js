// Figures for the admin's at-a-glance dashboard. Plain functions so they can be tested.
import { isUnsettledPayment } from './billing.js'
import { occupiedSpaces } from './wards.js'

const DAY = 86400000
const dayKey = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })

// The last `days` calendar days (WAT), oldest first.
export function lastDays(days, now = Date.now()) {
  return Array.from({ length: days }, (_, i) => dayKey(now - (days - 1 - i) * DAY))
}

function perDay(items, days, now, at, value) {
  const keys = lastDays(days, now)
  const totals = new Map(keys.map((k) => [k, 0]))
  for (const item of items) {
    const t = at(item)
    if (!t) continue
    const k = dayKey(t)
    if (totals.has(k)) totals.set(k, totals.get(k) + value(item))
  }
  return keys.map((date) => ({ date, value: totals.get(date) }))
}

export function patientsPerDay(visits = [], days = 14, now = Date.now()) {
  return perDay(visits, days, now, (v) => v.createdAt || v.openedAt, () => 1)
}

// Money actually collected (HMO portions and unconfirmed transfers excluded, refunds subtracted) plus shop sales.
export function revenuePerDay(payments = [], sales = [], days = 14, now = Date.now()) {
  const money = payments.filter((p) => !isUnsettledPayment(p)).map((p) => ({
    at: p.createdAt,
    amount: p.type === 'refund' ? -(p.amount || 0) : (p.methods || []).filter((m) => m.method !== 'hmo').reduce((s, m) => s + (m.amount || 0), 0),
  }))
  for (const s of sales) money.push({ at: s.createdAt, amount: s.total || 0 })
  return perDay(money, days, now, (m) => m.at, (m) => m.amount)
}

export function bedOccupancy(wards = [], visits = []) {
  const rows = wards.map((ward) => {
    const total = (ward.spaces || []).length
    const occupied = Math.min(total, occupiedSpaces(visits, ward.name).size)
    return { name: ward.name, total, occupied }
  }).filter((w) => w.total > 0)
  const total = rows.reduce((s, w) => s + w.total, 0)
  const occupied = rows.reduce((s, w) => s + w.occupied, 0)
  return { rows, total, occupied, pct: total ? Math.round((occupied / total) * 100) : 0 }
}

export function theatreSummary(surgeries = [], now = Date.now()) {
  const today = dayKey(now)
  const weekAgo = now - 7 * DAY
  const live = surgeries.filter((s) => s.status !== 'cancelled')
  return {
    today: live.filter((s) => s.scheduledAt && dayKey(s.scheduledAt) === today).length,
    inProgress: live.filter((s) => ['in_theatre', 'recovery'].includes(s.status)).length,
    upcoming: live.filter((s) => ['booked', 'pre_op'].includes(s.status)).length,
    doneThisWeek: live.filter((s) => s.status === 'completed' && Date.parse(s.updatedAt || s.scheduledAt) >= weekAgo).length,
  }
}

// Minutes from request to release for orders released in the last `days` days.
export function labTurnaround(orders = [], days = 14, now = Date.now()) {
  const since = now - days * DAY
  const minutes = []
  let late = 0
  let open = 0
  for (const order of orders) {
    const release = (order.history || []).filter((h) => h.action === 'release').at(-1)
    const target = order.service?.turnaroundMinutes
    if (release) {
      const t = Date.parse(release.at)
      if (t < since) continue
      const m = (t - Date.parse(order.createdAt)) / 60000
      if (Number.isFinite(m) && m >= 0) minutes.push(m)
    } else if (!['cancelled', 'released'].includes(order.status)) {
      open += 1
      if (target && now - Date.parse(order.createdAt) > target * 60000) late += 1
    }
  }
  minutes.sort((a, b) => a - b)
  const median = minutes.length ? minutes[Math.floor((minutes.length - 1) / 2)] : null
  return { released: minutes.length, median, open, late }
}
