import { Card, CardHead } from '@/components'
import { formatDateTime, naira } from '@/lib/format'
import { toKobo } from '@/lib/reportAmounts'

const channels = [['cash', 'Cash'], ['pos', 'POS / card'], ['transfer', 'Bank transfer']]
const lagosDay = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' })

export function CollectionsChart({ payments, since }) {
  const days = new Map()
  for (const payment of payments || []) {
    if (payment.syncConflict || ['pending', 'refund'].includes(payment.type) || !(Date.parse(payment.createdAt) >= since)) continue
    const date = lagosDay.format(new Date(payment.createdAt))
    const day = days.get(date) || { cash: 0, pos: 0, transfer: 0 }
    for (const method of payment.methods || []) {
      if (Object.hasOwn(day, method.method)) day[method.method] += toKobo(method.amount)
    }
    days.set(date, day)
  }
  const rows = [...days].map(([date, amounts]) => ({ date, amounts, total: Object.values(amounts).reduce((a, b) => a + b, 0) }))
    .filter(({ total }) => total > 0).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 14).reverse()
  const max = Math.max(1, ...rows.map(({ total }) => total))
  return (
    <Card>
      <CardHead title="Daily collections by payment method" />
      <p className="text-muted">Gross receipts on the latest 14 collection days in view. Refunds and HMO are shown in the payment totals.</p>
      <div className="reports-chart-key">{channels.map(([key, label]) => <span key={key}><i data-channel={key} />{label}</span>)}</div>
      {rows.length === 0 && <p className="text-muted">No collections in this period.</p>}
      {rows.map(({ date, amounts, total }) => (
        <div key={date} className="reports-chart-row">
          <span>{date}</span>
          <div className="reports-chart-track" aria-label={channels.map(([key, label]) => `${label} ${naira(amounts[key] / 100)}`).join(', ')}>
            {channels.map(([key, label]) => <i key={key} data-channel={key} style={{ width: `${100 * amounts[key] / max}%` }} title={`${label} ${naira(amounts[key] / 100)}`} />)}
          </div>
          <strong>{naira(total / 100)}</strong>
        </div>
      ))}
    </Card>
  )
}

export function ShiftVarianceChart({ closings, cashierName, onSelect }) {
  const rows = closings.slice(0, 10)
  const max = Math.max(1, ...rows.map((row) => Math.abs(row.variance || 0)))
  return (
    <Card>
      <CardHead title="Cash differences in the latest shifts" />
      {rows.length === 0 && <p className="text-muted">No shift reports submitted yet.</p>}
      {rows.map((row) => {
        const variance = row.variance || 0
        const label = variance === 0 ? 'Balanced' : `${naira(Math.abs(variance))} ${variance < 0 ? 'short' : 'over'}`
        return (
          <button key={row.id} type="button" className="reports-chart-row reports-chart-button" onClick={() => onSelect(row)}>
            <span>{cashierName(row.cashierId, row.cashierName)} · {formatDateTime(row.createdAt)}</span>
            <div className="reports-chart-track" aria-hidden="true"><i data-channel={variance < 0 ? 'short' : 'over'} style={{ width: `${Math.abs(variance) * 100 / max}%` }} /></div>
            <strong>{label}</strong>
          </button>
        )
      })}
    </Card>
  )
}

export function DoctorFeesChart({ doctors, nameFor }) {
  const rows = doctors.filter((row) => row.id !== 'unattributed')
  const max = Math.max(1, ...rows.map((row) => Math.abs(row.fees + row.prescriptions)))
  if (!rows.length) return null
  return (
    <Card>
      <CardHead title="Billed activity by doctor" />
      {rows.map((row) => (
        <div key={row.id} className="reports-chart-row">
          <span>{nameFor(row)}</span>
          <div className="reports-chart-track" aria-hidden="true"><i data-channel={row.fees + row.prescriptions < 0 ? 'short' : 'cash'} style={{ width: `${Math.abs(row.fees + row.prescriptions) * 100 / max}%` }} /></div>
          <strong>{naira((row.fees + row.prescriptions) / 100)}</strong>
        </div>
      ))}
    </Card>
  )
}
