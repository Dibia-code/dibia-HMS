import {receipts,collectionSummary} from '@/lib/collections'
import { useMemo, useState } from 'react'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { usePageHeader, Card, CardHead, DataTable, StatRow, StatCard, Pill, Modal } from '@/components'
import { naira, formatDateTime } from '@/lib/format'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { METHOD_LABEL } from '@/lib/billing'
import { summarizePatientBilling, toKobo } from '@/lib/reportAmounts'
import { CollectionsChart, DoctorFeesChart, ShiftVarianceChart } from './ReportCharts'
import './reports.css'

const DAY = 86_400_000
const LAGOS_OFFSET = 3_600_000
const lagosCalendar = () => new Date(Date.now() + LAGOS_OFFSET)
const startOfToday = () => {
  const date = lagosCalendar()
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - LAGOS_OFFSET
}
const startOfMonth = () => {
  const date = lagosCalendar()
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1) - LAGOS_OFFSET
}

const PERIODS = [
  { key: 'today', label: 'Today', since: () => startOfToday() },
  { key: 'week', label: 'Last 7 days', since: () => startOfToday() - 6 * DAY },
  { key: 'month', label: 'This month', since: startOfMonth },
  { key: 'all', label: 'All time', since: () => 0 },
]

// Reports — management read-only view of takings and the cashiers' end-of-shift
// closing reports (§5). REPORTS_VIEW.
export default function ReportsPage() {
  const base = useRepo()
  const { can,user } = useAuth()
  const management=can(PERM.DASHBOARD_ADMIN) && user.roles.some(r=>['super_admin','facility_admin','ceo_owner'].includes(r))
  const [branch,setBranch]=useState('')
  const repo=useMemo(()=>management ? base.withScope({branchId:branch || null}) : base,[base,management,branch])
  const {data:branches}=useLiveQuery(()=>management ? base.list('branches') : [],[management,base])
  const {data:refunds}=useLiveQuery(()=>repo.list('refunds'),[repo])
  const [period, setPeriod] = useState('today')
  const [selectedClosing, setSelectedClosing] = useState(null)
  const [view, setView] = useState('overview')

  const { data: sales } = useLiveQuery(() => repo.list('sales'), [repo])
  const { data: reports } = useLiveQuery(() => repo.list('shift_reports'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const showDoctors = can(PERM.CEO_VIEW)
  const { data: prescriptions } = useLiveQuery(() => showDoctors ? repo.list('prescriptions') : [], [repo, showDoctors])
  const { data: dispensings } = useLiveQuery(() => showDoctors ? repo.list('dispensings') : [], [repo, showDoctors])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])


  const cashierName = (id, fallback) => staff?.find((s) => s.id === id)?.name || fallback || 'Cashier'
  const since = PERIODS.find((p) => p.key === period).since()

  const welfare=(visits||[]).filter(v=>v.waiver&&Date.parse(v.waiver.at)>=since&&Date.parse(v.waiver.at)<startOfToday()+DAY&&(!repo.branchId||v.branchId===repo.branchId))
  const summary=collectionSummary(receipts(payments || [],sales || [],refunds || []),{since,until:startOfToday()+DAY,branch:repo.branchId})
  const totals = useMemo(() => {
    const inWindow = (sales || []).filter((s) => new Date(s.createdAt).getTime() >= since)
    const by = { cash: 0, pos: 0, transfer: 0, credit: 0 }
    for (const s of inWindow) by[s.payment] = (by[s.payment] || 0) + toKobo(s.total)
    return { ...by, total: by.cash + by.pos + by.transfer + by.credit, count: inWindow.length }
  }, [sales, since])

  const care = useMemo(() => summarizePatientBilling(visits || [], payments || [], since, { prescriptions: prescriptions || [], dispensings: dispensings || [] }), [visits, payments, since, prescriptions, dispensings])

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
  const reportViews = [['overview', 'Overview'], ['closings', 'Shift closings'], ['sales', 'Retail sales']]
  if (can(PERM.CEO_VIEW)) reportViews.push(['doctors', 'Doctors'])
  const doctorName = (row) => staff?.find((person) => person.id === row.id)?.name || row.name
  const doctorCols = [
    { key: 'name', header: 'Doctor / prescriber', render: doctorName },
    { key: 'visits', header: 'Visits billed', align: 'num', render: (row) => row.visits.size },
    { key: 'fees', header: 'Consultations billed', align: 'num', render: (row) => naira(row.fees / 100) },
    { key: 'prescriptions', header: 'Medicines billed from prescriptions', align: 'num', render: (row) => naira(row.prescriptions / 100) },
    { key: 'diagnostics', header: 'Diagnostics billed', align: 'num', render: (row) => naira(row.diagnostics / 100) },
    { key: 'attributed', header: 'Total attributed', align: 'num', render: (row) => naira((row.fees + row.prescriptions + row.diagnostics) / 100) },
  ]

  return (
    <div className="reports-page">
      <div className="reports-controls">
        <button type="button" className="filter-chip report-print" onClick={()=>window.print()}>Print A4</button>
        <div className="filter-chips" role="group" aria-label="Report view">
          {reportViews.map(([key, label]) => (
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
          {management && <label>Branch<select value={branch} onChange={e=>setBranch(e.target.value)}><option value="">All branches</option>{branches?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>}
          <StatCard label={`Social welfare waivers (${welfare.length})`} value={naira(welfare.reduce((sum,v)=>sum+v.waiver.amount,0))}/>
          <StatCard label="Net received" value={naira(summary.net)} />
          <p>Confirmed cash, card and transfers including walk-ins, less refunds and reversals. HMO and credit excluded. Lagos time.</p>
          <StatRow>
            <StatCard label="Net patient payments" value={naira(care.netPatientPayments / 100)} />
            <StatCard label="Billed to HMO" value={naira(care.hmo / 100)} />
            <StatCard label="Gross walk-in sales including credit" value={naira(totals.total / 100)} />
          </StatRow>
          <CollectionsChart payments={payments} since={since} />
          <div className="reports-breakdown">
            <Card>
              <CardHead title="Patient payments by method" />
              {care.methods.length === 0 ? <div className="empty-row">No patient payments in this period.</div> : care.methods.map(([k, v]) => (
                <div key={k} className="row-line"><span className="grow">{k === 'hmo' ? 'Billed to HMO' : METHOD_LABEL[k] || k}</span><span className="tabular fw-600">{naira(v / 100)}</span></div>
              ))}
            </Card>
            <Card>
              <CardHead title="Charges by visit department" />
              {care.departments.length === 0 ? <div className="empty-row">No department amounts for these visits.</div> : care.departments.map(([k, v]) => (
                <div key={k} className="row-line"><span className="grow">{k}</span><span className="tabular fw-600">{naira(v / 100)}</span></div>
              ))}
            </Card>
            <Card>
              <CardHead title="Charges by service" />
              {care.services.length === 0 ? <div className="empty-row">No service amounts for these visits.</div> : care.services.map(([k, v]) => (
                <div key={k} className="row-line"><span className="grow" style={{ textTransform: 'capitalize' }}>{k === 'pharmacy' ? 'Pharmacy charges' : k === 'bed' ? 'Bed and admission' : k}</span><span className="tabular fw-600">{naira(v / 100)}</span></div>
              ))}
            </Card>
          </div>
          <p className="text-muted">Charge totals cover items recorded in the selected period before bill-level taxes and levies. Payment totals use the date money was recorded and subtract refunds.</p>
        </>
      )}

      {view === 'doctors' && can(PERM.CEO_VIEW) && (
        <>
        <DoctorFeesChart doctors={care.doctors} nameFor={doctorName} />
        <Card>
          <CardHead title="Billed activity by doctor" />
          <p className="text-muted">Consultations follow the doctor on the charge. Medicine charges follow their linked prescription, less medicine returns. Diagnostic charges follow the ordering clinician. Charges also appear under their respective services.</p>
          {care.diagnosticServices.map(([name, kobo]) => (
            <div key={name} className="row-line"><span className="grow">{name}</span><strong>{naira(kobo / 100)}</strong></div>
          ))}
          <DataTable columns={doctorCols} rows={care.doctors} empty={<div className="empty-row">No attributed charges in this period.</div>} />
        </Card>
        </>
      )}

      {view === 'closings' && (
        <>
        <ShiftVarianceChart closings={closings} cashierName={cashierName} onSelect={setSelectedClosing} />
        <Card>
          <CardHead title="Shift closings" />
          <DataTable columns={closingCols} rows={closings} onRowClick={setSelectedClosing} empty={<div className="empty-row">No shift reports submitted yet.</div>} />
        </Card>
        </>
      )}

      {selectedClosing && (
        <Modal title={`Shift closed by ${cashierName(selectedClosing.cashierId, selectedClosing.cashierName)}`} onClose={() => setSelectedClosing(null)}>
          <div>{formatDateTime(selectedClosing.createdAt)}</div>
          <div className="refund-summary"><span>Expected cash</span><strong>{naira(selectedClosing.expectedCash ?? 0)}</strong></div>
          <div className="refund-summary"><span>Counted cash</span><strong>{naira(selectedClosing.countedCash ?? 0)}</strong></div>
          <div className="refund-summary"><span>Difference</span><strong>{naira(selectedClosing.variance ?? 0)}</strong></div>
          {selectedClosing.note && <p>{selectedClosing.note}</p>}
        </Modal>
      )}

      {view === 'sales' && (
        <>
          <StatRow>
            <StatCard label="Cash sales" value={naira(totals.cash / 100)} />
            <StatCard label="POS / card sales" value={naira(totals.pos / 100)} />
            <StatCard label="Transfer sales" value={naira(totals.transfer / 100)} />
            <StatCard label="Credit sales" value={naira(totals.credit / 100)} />
            <StatCard label="Total retail sales" value={naira(totals.total / 100)} />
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
