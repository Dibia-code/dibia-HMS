import { useMemo, useRef, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo, useSync } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useToast, usePageHeader, Card, Button, SectionLabel, Field, Input, Textarea } from '@/components'
import { isUnsettledPayment } from '@/lib/billing'
import { formatDateTime, naira } from '@/lib/format'
import './shift-close.css'

const startOfToday = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d.getTime() }

// Submit Report — the cashier's end-of-shift close (§5). Today's takings are
// auto-filled from this cashier's own sales (split by payment method), expected
// cash in the till is the cash portion, and the cashier counts the drawer. Any
// variance requires a note. Submitting writes a shift_report the management
// Reports screen reads — offline-first, like every other write.
export default function SubmitReportPage() {
  const { user } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const sync = useSync()
  const submitting = useRef(false)

  const [counted, setCounted] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const { data: refunds } = useLiveQuery(() => repo.list('refunds'), [repo])
  const { data: sales } = useLiveQuery(() => repo.list('sales'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])
  const { data: reports } = useLiveQuery(() => repo.list('shift_reports'), [repo])

  // A shift runs from this cashier's last closing report (or the start of today).
  const lastReport = useMemo(() => (reports || [])
    .filter((report) => report.cashierId === user.userId)
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))[0], [reports, user.userId])
  const since = lastReport ? new Date(lastReport.createdAt).getTime() : startOfToday()
  const { data: reportSync } = useLiveQuery(
    async () => lastReport ? { id: lastReport.id, pending: await repo.hasPendingShiftReport(lastReport.id) } : null,
    [repo, lastReport?.id, sync],
  )
  const ready = Boolean(refunds && sales && payments && reports)

  const till = useMemo(() => {
    const mine = (sales || []).filter((s) => s.cashierId === user.userId && new Date(s.createdAt).getTime() > since)
    const by = { cash: 0, pos: 0, transfer: 0, credit: 0 }
    for (const s of mine) by[s.payment] = (by[s.payment] || 0) + (s.total || 0)
    for (const r of refunds || []) {
      if (r.cashierId !== user.userId || Date.parse(r.createdAt) <= since) continue
      const method = sales?.find(s => s.id === r.saleId)?.payment
      if (method) by[method] = (by[method] || 0) - Number(r.amount)
    }
    const care = { cash: 0, pos: 0, transfer: 0, hmo: 0, refunds: 0 }
    for (const p of payments || []) {
      if (isUnsettledPayment(p) || p.cashierId !== user.userId || new Date(p.createdAt).getTime() <= since) continue
      if (p.type === 'refund') {
        for (const m of p.methods) if (m.method === 'cash') care.refunds += m.amount
        continue
      }
      for (const m of p.methods) care[m.method] = (care[m.method] || 0) + m.amount
    }
    return { ...by, care, total: by.cash + by.pos + by.transfer + by.credit, count: mine.length }
  }, [sales, refunds, payments, user.userId, since])

  const expectedMinor = Math.round((till.cash + till.care.cash - till.care.refunds) * 100)
  const expected = expectedMinor / 100
  const hasCounted = /^\d+(?:\.\d{1,2})?$/.test(counted) && Number.isSafeInteger(Math.round(Number(counted) * 100))
  const countedNum = hasCounted ? Number(counted) : null
  const variance = hasCounted ? (Math.round(countedNum * 100) - expectedMinor) / 100 : null
  const hasVariance = variance != null && variance !== 0

  async function submit() {
    if (!ready || submitting.current) return
    if (!hasCounted) {
      setError('Enter a non-negative cash amount with up to two decimal places.')
      return
    }
    if (variance !== 0 && !note.trim()) {
      setError('Add a note explaining the variance before submitting.')
      return
    }
    setError('')
    submitting.current = true
    setBusy(true)
    try {
      await repo.submitShiftReport({
        cashierId: user.userId,
        cashierName: user.name,
        expectedCash: expected,
        countedCash: countedNum,
        variance,
        note: hasVariance ? note.trim() : '',
        breakdown: { cash: till.cash, pos:till.pos, transfer: till.transfer, credit: till.credit, patientCash: till.care.cash, patientPos: till.care.pos, patientTransfer: till.care.transfer, patientHmo: till.care.hmo, cashRefunds: till.care.refunds },
        shiftStart: new Date(since).toISOString(),
        salesTotal: till.total,
        salesCount: till.count,
      })
      toast.success('Shift closed and report saved')
      setCounted('')
      setNote('')
    } catch (err) {
      toast.error(err.message || 'Could not submit report')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  usePageHeader({ title: 'Close shift', subtitle: 'Count the cash in your drawer before closing.' }, [])

  const demo = user.hospitalId === 'hosp_demo'
  const reportPending = reportSync?.id === lastReport?.id ? reportSync?.pending : null
  const reportStatus = demo ? 'Saved in this demo browser'
    : reportPending === false ? 'Synced · Available to your manager'
      : reportPending === true ? 'Saved on this device · Sync pending' : 'Checking sync status…'

  return (
    <div className="shift-close field-wide">
      <Card>
        <SectionLabel>Cash reconciliation</SectionLabel>
        <div className="shift-cash">
          <div>
            <div className="text-muted">Expected cash in till</div>
            <strong>{ready ? naira(expected) : 'Loading…'}</strong>
          </div>
          <Field label="Actual cash counted (₦)" htmlFor="counted" error={error && !hasCounted ? error : undefined}>
            <Input id="counted" inputMode="decimal" value={counted} disabled={!ready || busy}
              onChange={(event) => { setCounted(event.target.value); setError('') }} />
          </Field>
        </div>
        <div className="shift-result" role="status">
          {variance == null ? 'Enter your cash count to check the balance.'
            : variance === 0 ? <span className="status-ok">Balanced</span>
              : <span className="status-crit">{naira(Math.abs(variance))} {variance < 0 ? 'short' : 'over'}</span>}
        </div>
        {hasVariance && (
          <Field label="Reason for cash difference" htmlFor="note" error={error || undefined}>
            <Textarea id="note" required disabled={busy} value={note}
              onChange={(event) => { setNote(event.target.value); setError('') }} />
          </Field>
        )}
        <Button variant="primary" onClick={submit} disabled={busy || !ready || !hasCounted}>
          {busy ? 'Closing shift…' : 'Close shift and submit'}
        </Button>
        {lastReport && (
          <div className="shift-last-report" role="status">
            <strong>Last shift report · {formatDateTime(lastReport.createdAt)}</strong>
            <div>{reportStatus}</div>
          </div>
        )}
      </Card>

      <Card>
        <details className="shift-breakdown">
          <summary>Payment breakdown</summary>
          <p className="text-muted">Expected cash includes patient cash and retail cash, less cash refunds.</p>
          <SectionLabel>Cash drawer</SectionLabel>
          <div className="refund-summary"><span>Patient cash</span><span>{naira(till.care.cash)}</span></div>
          <div className="refund-summary"><span>Retail cash</span><span>{naira(till.cash)}</span></div>
          <div className="refund-summary"><span>Cash refunds</span><span>{naira(-till.care.refunds)}</span></div>
          <SectionLabel>Other payment methods</SectionLabel>
          <div className="refund-summary"><span>Patient POS / card</span><span>{naira(till.care.pos)}</span></div>
          <div className="refund-summary"><span>Patient bank transfers</span><span>{naira(till.care.transfer)}</span></div>
          <div className="refund-summary"><span>HMO receivables</span><span>{naira(till.care.hmo)}</span></div>
          <div className="refund-summary"><span>Retail card payments</span><span>{naira(till.pos)}</span></div>
          <div className="refund-summary"><span>Retail bank transfers</span><span>{naira(till.transfer)}</span></div>
          <div className="refund-summary"><span>Retail credit</span><span>{naira(till.credit)}</span></div>
          <div className="refund-summary total"><span>Total retail sales</span><span>{naira(till.total)}</span></div>
        </details>
      </Card>
    </div>
  )
}
