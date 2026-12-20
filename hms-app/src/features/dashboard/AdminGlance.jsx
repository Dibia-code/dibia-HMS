import { useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { Button, Card, CardHead, StatCard } from '@/components'
import { naira, number } from '@/lib/format'
import { bedOccupancy, labTurnaround, patientsPerDay, revenuePerDay, theatreSummary } from '@/lib/adminGlance'
import './adminGlance.css'

const short = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })
const compact = (n) => (n >= 1e6 ? `₦${(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `₦${Math.round(n / 1e3)}k` : `₦${n}`)

// One series, one colour: daily bars with a hover readout and a table view.
export function DailyBars({ title, rows, format, axisFormat = format }) {
  const [hover, setHover] = useState(null)
  const [table, setTable] = useState(false)
  const max = Math.max(1, ...rows.map((r) => r.value))
  const W = 560, H = 150, L = 48, B = 22, T = 8
  const slot = (W - L) / rows.length
  const y = (v) => T + (1 - Math.max(0, v) / max) * (H - T - B)
  const total = rows.reduce((s, r) => s + r.value, 0)
  const shown = hover != null ? rows[hover] : null
  return (
    <Card>
      <CardHead title={title}>
        <div className="spacer" />
        <Button size="sm" variant="quiet" onClick={() => setTable((t) => !t)}>{table ? 'Chart' : 'Table'}</Button>
      </CardHead>
      <div className="glance-readout">
        {shown ? <><strong>{format(shown.value)}</strong> on {short(shown.date)}</> : <><strong>{format(total)}</strong> in the last {rows.length} days · today {format(rows.at(-1).value)}</>}
      </div>
      {table ? (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>Day</th><th className="num">{title}</th></tr></thead>
          <tbody>{[...rows].reverse().map((r) => <tr key={r.date}><td data-label="Day">{short(r.date)}</td><td data-label={title} className="num">{format(r.value)}</td></tr>)}</tbody>
        </table></div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} className="glance-chart" role="img" aria-label={`${title}, last ${rows.length} days`} onMouseLeave={() => setHover(null)}>
          {[0, 0.5, 1].map((f) => <g key={f}>
            <line x1={L} x2={W} y1={y(max * f)} y2={y(max * f)} className="glance-grid" />
            <text x={L - 6} y={y(max * f) + 4} textAnchor="end" className="glance-axis">{axisFormat(Math.round(max * f))}</text>
          </g>)}
          {rows.map((r, i) => {
            const x = L + i * slot
            const bw = Math.max(2, slot - 4)
            return <g key={r.date} onMouseEnter={() => setHover(i)}>
              <rect x={x} y={T} width={slot} height={H - T - B} className="glance-hit" />
              {r.value > 0 && <rect x={x + 2} y={y(r.value)} width={bw} height={H - B - y(r.value)} rx="3" className={hover === i ? 'glance-bar on' : 'glance-bar'} />}
              {(i === 0 || i === rows.length - 1 || i % 7 === rows.length % 7) && <text x={x + slot / 2} y={H - 6} textAnchor="middle" className="glance-axis">{short(r.date)}</text>}
            </g>
          })}
        </svg>
      )}
    </Card>
  )
}

export default function AdminGlance({ ownerRepo }) {
  const local = useRepo()
  const repo = ownerRepo || local
  const { user } = useAuth()
  const { hospital } = useHospital()
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])
  const { data: refunds } = useLiveQuery(() => repo.list('refunds'), [repo])
  const { data: sales } = useLiveQuery(() => repo.list('sales'), [repo])
  const { data: surgeries } = useLiveQuery(() => repo.list('surgeries').catch(() => []), [repo])
  const { data: orders } = useLiveQuery(() => repo.list('diagnostic_orders').catch(() => []), [repo])

  const g = useMemo(() => ({
    patients: patientsPerDay(visits || []),
    revenue: revenuePerDay(payments || [], sales || [], 14, Date.now(), refunds || []),
    beds: bedOccupancy(hospital?.wards || [], visits || []),
    theatre: theatreSummary(surgeries || []),
    lab: labTurnaround(orders || []),
  }), [visits, payments, sales, refunds, hospital, surgeries, orders])

  const base = `/${user.hospitalSlug}`
  const tat = g.lab.median == null ? 'None yet' : g.lab.median < 120 ? `${Math.round(g.lab.median)} min` : `${(g.lab.median / 60).toFixed(1)} h`
  return (
    <section className="glance mt-3" aria-label="Hospital at a glance">
      <div className="grid grid-2">
        <DailyBars title="Patients seen" rows={g.patients} format={(n) => number(n)} />
        <DailyBars title="Money collected" rows={g.revenue} format={(n) => naira(n)} axisFormat={compact} />
      </div>
      <div className="grid grid-2 mt-3">
        <Card>
          <CardHead title="Bed occupancy"><div className="spacer" /><span className="glance-readout"><strong>{g.beds.occupied}</strong> of {g.beds.total} beds · {g.beds.pct}%</span></CardHead>
          {!g.beds.rows.length && <p className="text-muted">No wards set up. Add them in Nursing → Ward settings.</p>}
          {g.beds.rows.map((w) => {
            const pct = w.total ? Math.round((w.occupied / w.total) * 100) : 0
            return <div className="glance-meter-row" key={w.name}>
              <span className="glance-meter-label">{w.name}</span>
              <div className="glance-meter" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={`${w.name} occupancy`}>
                <div className={pct >= 90 ? 'glance-meter-fill full' : 'glance-meter-fill'} style={{ width: `${pct}%` }} />
              </div>
              <span className="glance-meter-value">{w.occupied}/{w.total}{pct >= 90 && <span className="glance-full"> ▲ nearly full</span>}</span>
            </div>
          })}
        </Card>
        <div className="stat-row cols-2x2 glance-tiles">
          <StatCard to={`${base}/theatre`} label="Operations today" value={number(g.theatre.today)} delta={`${g.theatre.inProgress} in theatre or recovery`} tone="info" />
          <StatCard to={`${base}/theatre`} label="Operations booked" value={number(g.theatre.upcoming)} delta={`${g.theatre.doneThisWeek} done in the last 7 days`} />
          <StatCard to={`${base}/diagnostics`} label="Lab turnaround (median)" value={tat} delta={`${g.lab.released} result${g.lab.released === 1 ? '' : 's'} released in 14 days`} tone="info" />
          <StatCard to={`${base}/diagnostics`} label="Lab requests running late" value={number(g.lab.late)} delta={`${g.lab.open} still open`} tone={g.lab.late ? 'warn' : 'ok'} />
        </div>
      </div>
    </section>
  )
}
