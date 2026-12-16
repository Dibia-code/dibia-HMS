import ManagerBriefing from './ManagerBriefing'
import { useMemo } from 'react'
import { useBaseRepo, useSyncEngine } from '@/data/RepositoryContext'
import { useAuth } from '@/auth/AuthContext'
import { useHospital } from '@/hooks/useHospital'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { Button, Card, CardHead, StatCard } from '@/components'
import { naira, number } from '@/lib/format'
import { settlement } from '@/lib/billing'
import { receipts, watDate } from '@/lib/collections'
import { bedOccupancy, patientsPerDay, revenuePerDay } from '@/lib/adminGlance'
import { oversight } from '../../../../backend/src/oversight.js'
import { DailyBars } from './AdminGlance'
import Collections from './Collections'

export default function ManagerOverview() {
  const { user } = useAuth()
  const { remote } = useSyncEngine()
  const base = useBaseRepo()
  const { data, error, reload, loading } = useLiveQuery(async () => {
    if (!remote.configured && user.hospitalId === 'hosp_demo') {
      const demo = base.withScope({ hospitalId: user.hospitalId, branchId: null })
      return oversight(entity => demo.list(entity))
    }
    if (!remote.configured) throw new Error('Connect to review all branches.')
    const response = await remote.request(remote.baseUrl + '/operations/overview', {credentials:'include',headers:{}})
    if (!response.ok) throw new Error('Check your connection and manager appointment.')
    return response.json()
  }, [user.hospitalId, base, remote], {watch: !remote.configured})

  return <>
    <Card className="mb-3">
      <CardHead title="All branches · Operations review">
        <Button onClick={reload} disabled={loading}>Refresh</Button>
      </CardHead>
      {error ? <p role="alert">{error.message}</p> : loading ? 'Updating…' : <Summary data={data}/>}
    </Card>
    <ManagerBriefing write/>
    {!loading && !error && data && <Details data={data}/>}
  </>
}

function Summary({data}) {
  const {config} = useHospital()
  const today = watDate(Date.now())
  const ledger = receipts(data.payments,data.sales,data.refunds).filter(r => r.date === today)
  const pending = data.payments.filter(p => p.type === 'pending' || p.status === 'pending' || p.syncConflict)
  const shifts = data.shift_reports.filter(s => watDate(s.createdAt) === today && Number(s.variance))
  const low = data.products.filter(p => p.quantity <= (p.reorderLevel ?? 0))
  const byVisit = new Map()
  for (const payment of data.payments) {
    if (!byVisit.has(payment.visitId)) byVisit.set(payment.visitId,[])
    byVisit.get(payment.visitId).push(payment)
  }
  const balances = data.visits.map(v => settlement(v,byVisit.get(v.id) || [],config))
  const total = key => balances.reduce((n,b) => n+b[key],0)
  const beds = bedOccupancy(config.wards,data.visits)
  const expenses = data.expenses.filter(e => watDate(e.createdAt) === today)
    .reduce((n,e) => n + Number(e.amount ?? (e.amountMinor || 0)/100),0)
  const refunds = ledger.filter(r => r.amount < 0)
  return <>
    <div className="stat-row cols-3">
      <StatCard label="Patient self-pay today" value={naira(ledger.filter(r => r.selfPaid && r.amount > 0).reduce((n,r) => n+r.amount,0))}/>
      <StatCard label="Cashier differences today" value={shifts.length} tone={shifts.length ? 'warn':'ok'}/>
      <StatCard label="Payments to verify" value={pending.length} tone={pending.length ? 'warn':'ok'}/>
    </div>
    <div className="stat-row cols-3">
      <StatCard label="Patient bills · all dates" value={naira(total('total'))}/>
      <StatCard label="Outstanding" value={naira(total('balance'))}/>
      <StatCard label="HMO receivables" value={naira(total('hmo'))}/>
    </div>
    <p>Expenses today · {naira(expenses)}</p>
    <details><summary>{beds.occupied} of {beds.total} beds occupied · {data.staff.filter(s => s.active !== false).length} active staff accounts</summary>
      {beds.rows.map(row => <p key={row.name}>{row.name} · {row.occupied}/{row.total} beds occupied</p>)}
      {data.branches.map(branch => <p key={branch.id}>{branch.name} · {data.staff.filter(s => s.active !== false && s.branchId === branch.id).length} assigned staff</p>)}
    </details>
    {pending.length > 0 && <details><summary>Payments awaiting verification</summary>
      {pending.map(p => <p key={p.id}>{p.providerReference || p.receiptNo || p.id} · {naira(p.amount)} · {p.syncConflict ? 'Sync conflict' : 'Pending'}</p>)}
    </details>}
    <details open={shifts.length > 0}>
      <summary>Review today’s refunds ({refunds.length}) and shift differences ({shifts.length})</summary>
      {refunds.map((r,i) => <p key={i}>{r.original} · {r.name || r.cashier} · {naira(r.amount)} · {r.reason || 'Reason missing'}</p>)}
      {shifts.map(s => <p key={s.id}>{s.cashierName || s.cashierId} · {naira(s.variance)}</p>)}
    </details>
    <details><summary>Stock at or below reorder level ({low.length})</summary>
      {low.map(p => <p key={p.id}>{p.name} · {data.branches.find(b => b.id === p.branchId)?.name} · {p.quantity} left</p>)}
    </details>
  </>
}

function Details({data}) {
  const repo = useMemo(() => ({list:key => data[key]}),[data])
  return <>
    <Collections repo={repo}/>
    <div className="glance grid grid-2">
      <DailyBars title="Visits · all branches" rows={patientsPerDay(data.visits)} format={n => number(n)}/>
      <DailyBars title="Net collected · all branches" rows={revenuePerDay(data.payments,data.sales,14,Date.now(),data.refunds)} format={n => naira(n)}/>
    </div>
  </>
}
