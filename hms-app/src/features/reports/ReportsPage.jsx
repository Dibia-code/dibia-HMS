import { useMemo, useState } from 'react'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { usePageHeader, Card, CardHead, DataTable, StatRow, StatCard, Pill } from '@/components'
import { naira, formatDateTime } from '@/lib/format'
import { useHospital } from '@/hooks/useHospital'
import { isPendingPayment, settlement, METHOD_LABEL } from '@/lib/billing'
import './reports.css'

const DAY = 86_400_000
const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }

const PERIODS = [
  { key: 'today', label: 'Today', since: () => startOfToday() },
  { key: 'week', label: 'This week', since: () => Date.now() - 7 * DAY },
  { key: 'month', label: 'This month', since: () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() } },
  { key: 'all', label: 'All time', since: () => 0 },
]

// Reports — management read-only view of takings and the cashiers' end-of-shift
// closing reports (§5). REPORTS_VIEW.
export default function ReportsPage() {
  const repo = useRepo()
  const [period, setPeriod] = useState('today')
  const [view, setView] = useState('overview')

  const { data: sales } = useLiveQuery(() => repo.list('sales'), [repo])
  const { data: reports } = useLiveQuery(() => repo.list('shift_reports'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])
  const { config } = useHospital()

  const cashierName = (id, fallback) => staff?.find((s) => s.id === id)?.name || fallback || 'Cashier'
  const since = PERIODS.find((p) => p.key === period).since()

  const totals = useMemo(() => {
    const inWindow = (sales || []).filter((s) => new Date(s.createdAt).getTime() >= since)
    const by = { cash: 0, transfer: 0, credit: 0 }
    for (const s of inWindow) by[s.payment] = (by[s.payment] || 0) + (s.total || 0)
    return { ...by, total: by.cash + by.transfer + by.credit, count: inWindow.length }
  }, [sales, since])

  const care = useMemo(() => {
    const inWindow = (payments || []).filter((p) => !isPendingPayment(p) && new Date(p.createdAt).getTime() >= since)
    const method = {}
    for (const p of inWindow) {
      for (const m of p.methods) method[m.method] = (method[m.method] || 0) + (p.type === 'refund' ? -m.amount : m.amount)
    }
    const byVisit = new Map()
    for (const p of payments || []) {
      if (!byVisit.has(p.visitId)) byVisit.set(p.visitId, [])
      byVisit.get(p.visitId).push(p)
    }
    const dept = {}
    const service = {}
    const ids = new Set(inWindow.map((p) => p.visitId))
    for (const v of visits || []) {
      if (!ids.has(v.id)) continue
      const st = settlement(v, byVisit.get(v.id) || [], config)
      if (st.total <= 0) continue
      const share = Math.min(1, (st.paid + st.hmo) / st.total)
      const d = v.route?.department || 'Not assigned'
      dept[d] = (dept[d] || 0) + st.total * share
      for (const l of st.lines) service[l.type] = (service[l.type] || 0) + l.amount * share
    }
    return { method, dept, service }
  }, [payments, visits, since, config])

  const closings = useMemo(
    () => [...(reports || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [reports],
  )

  usePageHeader({ title: 'Reports', subtitle: 'Patient payments, retail sales and shift closings' }, [])

  const saleCols = [
    { key: 'reference', header: 'Reference', render: (r) => <span className="cell-strong">{r.reference}</span> },
    { key: 'cashierId', header: 'Cashier', render: (r) => cashierName(r.cashierId, r.cashierName) },
    { key: 'payment', header: 'Payment', render: (r) => <span style={{ textTransform: 'capitalize' }}>{r.payment}</span> },
    { key: 'createdAt', header: 'Time', render: (r) => formatDateTime(r.createdAt) },
    { key: 'total', header: 'Amount', align: 'num', render: (r) => naira(r.total || 0) },
  ]
  const saleRows = useMemo(
    () => (sales || []).filter((s) => new Date(s.createdAt).getTime() >= since).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
    [sales, since],
  )

  const closingCols = [
    { key: 'createdAt', header: 'Closed', render: (r) => formatDateTime(r.createdAt) },
    { key: 'cashierId', header: 'Cashier', render: (r) => <span className="cell-strong">{cashierName(r.cashierId, r.cashierName)}</span> },
    { key: 'expectedCash', header: 'Expected cash', align: 'num', render: (r) => naira(r.expectedCash ?? 0) },
    { key: 'countedCash', header: 'Counted cash', align: 'num', render: (r) => naira(r.countedCash ?? 0) },
    { key: 'variance', header: 'Difference', render: (r) => {
      const variance = r.variance ?? 0
      return <Pill tone={variance === 0 ? 'confirmed' : 'critical'}>
        {variance === 0 ? 'Balanced' : `${naira(Math.abs(variance))} ${variance < 0 ? 'short' : 'over'}`}
      </Pill>
    } },
    { key: 'note', header: 'Note', render: (r) => r.note || '—' },
  ]
  const netPatientPayments = (care.method.cash || 0) + (care.method.pos || 0) + (care.method.transfer || 0)

  return (
    <div className="reports-page">
      <div className="reports-controls">
        <div className="filter-chips" role="group" aria-label="Report view">
          {[['overview', 'Overview'], ['closings', 'Shift closings'], ['sales', 'Retail sales']].map(([key, label]) => (
            <button key={key} type="button" className={`filter-chip ${view === key ? 'active' : ''}`}
              aria-pressed={view === key} onClick={() => setView(key)}>{label}</button>
          ))}
        </div>
        {view !== 'closings' && (
          <div className="filter-chips" role="group" aria-label="Reporting period">
            {PERIODS.map((p) => (
              <button key={p.key} type="button" className={`filter-chip ${period === p.key ? 'active' : ''}`}
                aria-pressed={period === p.key} onClick={() => setPeriod(p.key)}>{p.label}</button>
            ))}
          </div>
        )}
      </div>

      {view === 'overview' && (
        <>
          <StatRow>
            <StatCard label="Net patient payments" value={naira(netPatientPayments)} />
            <StatCard label="Billed to HMO" value={naira(care.method.hmo || 0)} />
            <StatCard label="Retail sales" value={naira(totals.total)} />
          </StatRow>
          <div className="reports-breakdown">
            <Card>
              <CardHead title="Patient payments by method" />
              {Object.keys(care.method).length === 0 ? <div className="empty-row">No patient payments in this period.</div> : Object.entries(care.method).map(([k, v]) => (
                <div key={k} className="row-line"><span className="grow">{k === 'hmo' ? 'Billed to HMO' : METHOD_LABEL[k] || k}</span><span className="tabular fw-600">{naira(v)}</span></div>
              ))}
            </Card>
            <Card>
              <CardHead title="By department" />
              {Object.keys(care.dept).length === 0 ? <div className="empty-row">No department amounts for these visits.</div> : Object.entries(care.dept).map(([k, v]) => (
                <div key={k} className="row-line"><span className="grow">{k}</span><span className="tabular fw-600">{naira(v)}</span></div>
              ))}
            </Card>
            <Card>
              <CardHead title="By service type" />
              {Object.keys(care.service).length === 0 ? <div className="empty-row">No service amounts for these visits.</div> : Object.entries(care.service).map(([k, v]) => (
                <div key={k} className="row-line"><span className="grow" style={{ textTransform: 'capitalize' }}>{k === 'pharmacy' ? 'Pharmacy charges' : k === 'bed' ? 'Bed and admission' : k}</span><span className="tabular fw-600">{naira(v)}</span></div>
              ))}
            </Card>
          </div>
          <p className="text-muted">Department and service estimates use the full settlement history of visits with payments in this period, including HMO cover.</p>
        </>
      )}

      {view === 'closings' && (
        <Card>
          <CardHead title="Shift closings" />
          <DataTable columns={closingCols} rows={closings} empty={<div className="empty-row">No shift reports submitted yet.</div>} />
        </Card>
      )}

      {view === 'sales' && (
        <>
          <StatRow>
            <StatCard label="Cash sales" value={naira(totals.cash)} />
            <StatCard label="Transfer sales" value={naira(totals.transfer)} />
            <StatCard label="Credit sales" value={naira(totals.credit)} />
            <StatCard label="Total retail sales" value={naira(totals.total)} />
          </StatRow>
          <Card>
            <CardHead title={`Retail sales (${saleRows.length})`} />
            <DataTable columns={saleCols} rows={saleRows} empty={<div className="empty-row">No retail sales in this period.</div>} />
          </Card>
        </>
      )}
    </div>
  )
}
