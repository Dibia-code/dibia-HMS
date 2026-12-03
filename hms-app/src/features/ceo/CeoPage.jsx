import { useCallback, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { usePageHeader, Card, SectionLabel, Icon } from '@/components'
import { naira, nairaCompact } from '@/lib/format'

const DAY = 86_400_000
const startOfToday = () => Math.floor((Date.now() + 3_600_000) / DAY) * DAY - 3_600_000
const daysUntil = (iso) => (iso ? Math.round((new Date(iso).getTime() - Date.now()) / DAY) : Infinity)
const isToday = (iso) => iso && new Date(iso).getTime() >= startOfToday()

// CEO / Owner view (§4) — a cross-branch cockpit: headline numbers, one-tap
// "act as" any role, per-branch performance, and alerts. Every figure here is
// derived from live local data, never hard-coded.
export default function CeoPage() {
  const { user } = useAuth()
  const branchRepo = useRepo()
  const repo = useMemo(() => branchRepo.withScope({ branchId: null }), [branchRepo])
  const slug = user?.hospitalSlug

  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])
  const { data: sales } = useLiveQuery(() => repo.list('sales'), [repo])
  const { data: refunds } = useLiveQuery(() => repo.list('refunds'), [repo])
  const { data: products } = useLiveQuery(() => repo.list('products'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: branches } = useLiveQuery(() => repo.list('branches'), [repo])
  const { data: customers } = useLiveQuery(() => repo.list('customers'), [repo])
  const { data: reports } = useLiveQuery(() => repo.list('shift_reports'), [repo])

  const costOf = useMemo(() => {
    const m = new Map((products || []).map((p) => [p.id, p.costPrice || 0]))
    return (productId) => m.get(productId) || 0
  }, [products])

  const profitOfSale = useCallback(
    (s) => (s.items || []).reduce((sum, l) => sum + ((l.price || 0) - costOf(l.productId)) * (l.qty || 0), 0),
    [costOf],
  )

  const stats = useMemo(() => {
    const todays = (sales || []).filter((s) => isToday(s.createdAt))
    return {
      profitToday: todays.reduce((sum, s) => sum + profitOfSale(s), 0),
      stockValue: (products || []).reduce((sum, p) => sum + (p.quantity || 0) * (p.costPrice || 0), 0),
      staffActive: (staff || []).filter((s) => s.active !== false).length,
    }
  }, [sales, products, staff, profitOfSale])

  const collections = useMemo(() => {
    const byDesk = new Map()
    function add(desk, record, amount) {
      const key = JSON.stringify([desk, record.branchId, record.cashierId || record.cashierName])
      const row = byDesk.get(key) || {
        key,
        desk,
        branch: branches?.find((branch) => branch.id === record.branchId)?.name || 'Unassigned branch',
        collector: record.cashierName || (record.cashierId && staff?.find((member) => member.id === record.cashierId)?.name) || 'Unrecorded collector',
        amount: 0,
      }
      row.amount += amount
      byDesk.set(key, row)
    }
    for (const payment of payments || []) {
      if (!isToday(payment.createdAt)) continue
      const received = (payment.methods || []).reduce((sum, method) =>
        ['cash', 'pos', 'transfer'].includes(method.method) ? sum + (Number(method.amount) || 0) : sum, 0)
      add('Hospital cashier', payment, payment.type === 'refund' ? -received : received)
    }
    const salesById = new Map((sales || []).map((sale) => [sale.id, sale]))
    for (const sale of salesById.values()) {
      if (!isToday(sale.createdAt) || !['completed', 'refunded'].includes(sale.status) || !['cash', 'pos', 'transfer'].includes(sale.payment)) continue
      add('Pharmacy counter', sale, Number(sale.total) || 0)
    }
    for (const refund of refunds || []) {
      const sale = salesById.get(refund.saleId)
      if (!sale || !['cash', 'pos', 'transfer'].includes(sale.payment) || !isToday(refund.createdAt || refund.refundedAt)) continue
      add('Pharmacy counter', refund, -(Number(refund.amount) || 0))
    }
    return [...byDesk.values()].filter((row) => row.amount !== 0).sort((a, b) => b.amount - a.amount)
  }, [payments, sales, refunds, branches, staff])

  const branchPerf = useMemo(
    () =>
      (branches || []).map((b) => {
        const bsales = (sales || []).filter((s) => s.branchId === b.id && isToday(s.createdAt))
        const staffCount = (staff || []).filter((s) => s.branchId === b.id).length
        return {
          id: b.id,
          name: b.name + (b.isMain ? ' (Head office)' : ''),
          staffCount,
          count: bsales.length,
          sales: bsales.reduce((sum, s) => sum + (s.total || 0), 0),
          profit: bsales.reduce((sum, s) => sum + profitOfSale(s), 0),
        }
      }),
    [branches, sales, staff, profitOfSale],
  )

  const alerts = useMemo(() => {
    const out = []
    const restock = (products || []).filter((p) => (p.quantity || 0) <= (p.reorderLevel || 0))
    if (restock.length) out.push({ tone: 'warn', icon: 'alert', a1: `${restock.length} product${restock.length === 1 ? '' : 's'} need restocking`, a2: restock.slice(0, 3).map((p) => p.name).join(', ') })
    const expiring = (products || []).filter((p) => daysUntil(p.expiry) <= 30)
    if (expiring.length) out.push({ tone: 'warn', icon: 'alert', a1: `${expiring.length} product${expiring.length === 1 ? '' : 's'} near expiry`, a2: 'Within the 30-day expiry window' })
    const overdue = (customers || []).filter((c) => c.standing === 'overdue')
    if (overdue.length) out.push({ tone: 'critical', icon: 'alert', a1: `${overdue.length} overdue credit account${overdue.length === 1 ? '' : 's'}`, a2: overdue.map((c) => c.name).join(', ') })
    const variances = (reports || []).filter((r) => (r.variance || 0) !== 0)
    if (variances.length) out.push({ tone: 'critical', icon: 'alert', a1: 'Cash variance on a closing report', a2: `${variances.length} shift${variances.length === 1 ? '' : 's'} did not balance` })
    if (!out.length) out.push({ tone: 'ok', icon: 'check', a1: 'All systems normal', a2: 'No stock, credit, or cash-variance alerts' })
    return out
  }, [products, customers, reports])

  usePageHeader({ title: 'CEO View', subtitle: 'All branches, remote monitoring' }, [])

  const actAs = [
    { label: 'Open pharmacy counter', to: 'pos' },
    { label: 'Act as Inventory Officer', to: 'inventory' },
    { label: 'Act as Purchasing', to: 'purchasing' },
    { label: 'Act as Warehouse Manager', to: 'warehouse' },
    { label: 'Manage staff & roles', to: 'staff' },
  ]

  return (
    <>
      <div className="stat-row">
        <div className="stat-card"><div className="label">Recorded collections today</div><div className="value">{naira(collections.reduce((total, row) => total + row.amount, 0))}</div></div>
        <div className="stat-card"><div className="label">Pharmacy gross margin (est.)</div><div className="value">{naira(stats.profitToday)}</div></div>
        <div className="stat-card"><div className="label">Total stock value</div><div className="value">{nairaCompact(stats.stockValue)}</div></div>
        <div className="stat-card"><div className="label">Staff active now</div><div className="value">{stats.staffActive}</div></div>
      </div>

      <Card className="mt-3 mb-3">
        <SectionLabel>Collections by desk and collector</SectionLabel>
        <p className="text-muted">Cash, card and bank transfer. Recorded refunds reduce collections on the day of the refund.</p>
        {collections.length ? collections.map((row) => (
          <div className="row-line" key={row.key}>
            <span className="grow"><strong>{row.desk} · {row.collector}</strong><span className="r-sub">{row.branch}</span></span>
            <strong>{naira(row.amount)}</strong>
          </div>
        )) : <p>No collections recorded today.</p>}
      </Card>

      <Card className="mt-3 mb-3">
        <SectionLabel>Act as</SectionLabel>
        <div style={{ fontSize: 12.5, color: 'var(--muted-3)', marginBottom: 14 }}>
          As the owner, you have full access — jump into any part of the system directly, the same as any staff member would.
        </div>
        <div className="act-as">
          {actAs.map((a) => (
            <Link key={a.to} className="btn btn-ghost" to={`/${slug}/${a.to}`}>{a.label}</Link>
          ))}
        </div>
      </Card>

      <div className="grid grid-2">
        <Card>
          <SectionLabel>Branch performance (today)</SectionLabel>
          {branchPerf.length === 0 ? (
            <div className="empty-row">No branches yet.</div>
          ) : (
            branchPerf.map((b) => (
              <div key={b.id} className="branch-perf">
                <div>
                  <div className="bp-name">{b.name}</div>
                  <div className="bp-sub">{b.staffCount} staff · {b.count} sale{b.count === 1 ? '' : 's'} today</div>
                </div>
                <div className="bp-figs">
                  <div className="bp-fig"><div className="n">{naira(b.sales)}</div><div className="l">Sales</div></div>
                  <div className="bp-fig"><div className="n">{naira(b.profit)}</div><div className="l">Profit</div></div>
                </div>
              </div>
            ))
          )}
        </Card>

        <Card>
          <SectionLabel>Alerts</SectionLabel>
          {alerts.map((a, i) => (
            <div key={i} className={`alert-row ${a.tone}`}>
              <Icon name={a.icon} />
              <div><div className="a1">{a.a1}</div><div className="a2">{a.a2}</div></div>
            </div>
          ))}
        </Card>
      </div>
    </>
  )
}
