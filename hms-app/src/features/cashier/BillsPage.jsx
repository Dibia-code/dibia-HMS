import { useMemo, useState } from 'react'
import { useRecordView } from '@/hooks/useRecordView'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo, useSync } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { useToast, usePageHeader, Button, Card, DataTable, Pill, Modal, ConfirmDialog, Field, Input, Select, Textarea } from '@/components'
import { isPendingPayment, settlement, BILL_STATUS, METHOD_LABEL } from '@/lib/billing'
import { TAX_CLASSES } from '@/lib/tax'
import { TaxBreakdown } from './TaxBreakdown'
import { naira, formatDateTime, formatDate } from '@/lib/format'
import { uuid } from '@/lib/id'
import { ReceiptView } from './Receipt'

const FILTERS = [
  { key: 'all', label: 'All' },
  { key: 'outstanding', label: 'Outstanding' },
  { key: 'settled', label: 'Settled' },
  { key: 'follow-up', label: 'Payment follow-up' },
]

function refundable(payment, all) {
  const cash = payment.methods.filter((m) => m.method !== 'hmo').reduce((s, m) => s + m.amount, 0)
  const already = all.filter((p) => p.type === 'refund' && !p.syncConflict && p.refundOf === payment.id).reduce((s, p) => s + p.amount, 0)
  return Math.max(0, Math.round((cash - already) * 100) / 100)
}

export default function BillsPage() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const sync = useSync()
  const { data: paymentQueue } = useLiveQuery(() => repo.listPaymentSyncIssues(), [repo, sync])
  const syncIssues = (paymentQueue || []).filter((entry) => entry.status === 'rejected' || (sync.lastError && entry.status === 'pending'))
  const issueVisits = new Set(syncIssues.map((entry) => entry.payload.visitId))
  const toast = useToast()
  const navigate = useNavigate()
  const { hospital, config } = useHospital()

  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])

  const [filter, setFilter] = useState('all')
  const [openId, setOpenId] = useState(null)
  const [verifying, setVerifying] = useState(null)
  const [receipt, setReceipt] = useState(null)
  const [refunding, setRefunding] = useState(null)
  const [refundForm, setRefundForm] = useState({ amount: '', method: 'cash', reason: '' })
  const [refundError, setRefundError] = useState('')
  const [refundConfirm, setRefundConfirm] = useState(false)
  const [chargeToRemove, setChargeToRemove] = useState(null)
  const [busy, setBusy] = useState(false)
  const [chargeLabel, setChargeLabel] = useState('')
  const [chargeAmount, setChargeAmount] = useState('')
  const [chargeTaxClass, setChargeTaxClass] = useState('zero_rated')

  usePageHeader({ title: 'Bills and receipts', subtitle: 'Every patient bill, current and settled' }, [])

  const byVisit = useMemo(() => {
    const map = new Map()
    for (const p of payments || []) {
      if (!map.has(p.visitId)) map.set(p.visitId, [])
      map.get(p.visitId).push(p)
    }
    return map
  }, [payments])

  const allRows = useMemo(
    () =>
      (visits || []).map((v) => {
        const pays = byVisit.get(v.id) || []
        return { id: v.id, visit: v, pays, st: settlement(v, pays, config) }
      }),
    [visits, byVisit, config],
  )

  const rows = allRows
        .filter((r) => filter === 'follow-up' ? issueVisits.has(r.id) || r.pays.some((payment) => isPendingPayment(payment) || payment.reversal) : r.st.status !== 'empty')
        .filter((r) => (filter === 'outstanding' ? r.st.balance > 0 : filter === 'settled' ? r.st.status === 'settled' : true))
        .sort((a, b) => new Date(b.visit.openedAt) - new Date(a.visit.openedAt))

  const detail = openId ? allRows.find((r) => r.id === openId) : null
  useRecordView(detail ? { recordType: 'bill', recordId: detail.visit.id, patientId: detail.visit.patientId, patientName: detail.visit.patientName, label: `bill ${detail.visit.visitNo}` } : null)

  async function confirmTransfer() {
    setBusy(true)
    try {
      const record = await repo.confirmPendingPayment({ id: verifying.id, config, actorId: user.userId, cashierName: user.name })
      setVerifying(null)
      setReceipt(record)
      toast.success('Payment confirmed')
    } catch (error) {
      toast.error(error.message || 'Could not confirm the payment')
    } finally {
      setBusy(false)
    }
  }

  function startRefund(p, pays, reversal = false) {
    const pos = (p.methods || []).filter((method) => method.method === 'pos').reduce((sum, method) => sum + method.amount, 0)
    const reversed = pays.filter((entry) => entry.refundOf === p.id && !entry.syncConflict && entry.methods?.[0]?.method === 'pos').reduce((sum, entry) => sum + entry.amount, 0)
    const remaining = refundable(p, pays)
    const max = reversal ? Math.min(remaining, Math.max(0, Math.round((pos - reversed) * 100) / 100)) : remaining
    if (max <= 0) {
      toast.error('There is no remaining POS amount to reverse.')
      return
    }
    const firstMethod = p.methods.find((m) => m.method !== 'hmo')?.method || 'cash'
    setRefundForm({ amount: String(max), method: reversal ? 'pos' : firstMethod, reason: '' })
    setRefundError('')
    setRefunding({ payment: p, max, reversal })
  }

  async function addBillItem(visit) {
    const label = chargeLabel.trim()
    const amount = Number(String(chargeAmount).replace(/,/g, ''))
    if (!label || !Number.isFinite(amount) || amount <= 0) {
      toast.error('Enter a bill item and a valid amount')
      return
    }
    try {
      await repo.updateVisit(visit.id, { charges: [...(visit.charges || []), { id: uuid(), type: 'service', label, qty: 1, unitPrice: Math.round(amount * 100) / 100, taxClass: chargeTaxClass, at: new Date().toISOString() }] }, { actorId: user.userId, action: 'bill.charge.added', ref: `${visit.patientName} · ${label} · ${TAX_CLASSES[chargeTaxClass].label}` })
      setChargeLabel('')
      setChargeTaxClass('zero_rated')
      setChargeAmount('')
      toast.success('Bill item added')
    } catch (error) {
      toast.error(error.message || 'Could not add the bill item')
    }
  }

  async function removeBillItem(visit, charge) {
    const charges = (visit.charges || []).filter((item) => item.id !== charge.id)
    const revised = settlement({ ...visit, charges }, detail.pays, config)
    if (revised.total + 0.001 < detail.st.paid + detail.st.hmo) {
      toast.error('This item cannot be removed because recorded payments already cover more than the revised bill')
      return
    }
    try {
      await repo.updateVisit(visit.id, { charges }, { actorId: user.userId, action: 'bill.charge.removed', ref: `${visit.patientName} · ${charge.label}` })
      setChargeToRemove(null)
      toast.success('Bill item removed')
    } catch (error) {
      toast.error(error.message || 'Could not remove the bill item')
    }
  }

  function reviewRefund() {
    const amount = Number(String(refundForm.amount).replace(/,/g, ''))
    if (!Number.isFinite(amount) || amount <= 0) return setRefundError('Enter the amount to refund')
    if (amount > refunding.max + 0.001) return setRefundError(`The most that can be refunded is ${naira(refunding.max)}`)
    if (refundForm.reason.trim().length < 3) return setRefundError('A reason is required')
    setRefundError('')
    setRefundConfirm(true)
  }

  async function doRefund() {
    setBusy(true)
    try {
      const record = await repo.recordRefund({
        payment: refunding.payment,
        amount: Math.round(Number(String(refundForm.amount).replace(/,/g, '')) * 100) / 100,
        method: refundForm.method,
        reason: refundForm.reason.trim(),
        reversal: refunding.reversal,
        actorId: user.userId,
        cashierName: user.name,
      })
      setRefundConfirm(false)
      setRefunding(null)
      setReceipt(record)
      toast.success(refunding.reversal ? 'POS reversal recorded' : 'Refund recorded')
    } catch (err) {
      toast.error(err.message || 'Could not record the refund')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <div className="filter-chips mb-2">
        {FILTERS.map((f) => (
          <button key={f.key} type="button" className={`filter-chip ${filter === f.key ? 'active' : ''}`} onClick={() => setFilter(f.key)}>
            {f.label}
          </button>
        ))}
      </div>

      <Card>
        <DataTable
          rowStatus={(r) => BILL_STATUS[r.st.status].row}
          onRowClick={(r) => setOpenId(r.id)}
          columns={[
            { key: 'patient', header: 'Patient', render: (r) => (<div><div className="cell-strong">{r.visit.patientName}</div><div className="cell-sub">{r.visit.dibiaId}</div></div>) },
            { key: 'visit', header: 'Visit', render: (r) => (<div><div>{r.visit.visitNo}</div><div className="cell-sub">{formatDate(r.visit.openedAt)}</div></div>) },
            { key: 'total', header: 'Total', align: 'num', render: (r) => naira(r.st.total) },
            { key: 'paid', header: 'Paid', align: 'num', render: (r) => naira(r.st.paid) },
            { key: 'hmo', header: 'HMO', align: 'num', render: (r) => (r.st.hmo ? naira(r.st.hmo) : '') },
            { key: 'bal', header: 'Balance', align: 'num', render: (r) => <span className={r.st.balance > 0 ? 'text-critical fw-600' : ''}>{naira(r.st.balance)}</span> },
            { key: 'status', header: 'Status', render: (r) => <Pill tone={BILL_STATUS[r.st.status].tone}>{BILL_STATUS[r.st.status].label}</Pill> },
          ]}
          rows={rows}
          empty={<div className="empty-row">No bills match this filter.</div>}
        />
      </Card>

      {detail && (
        <Modal
          wide
          title={`${detail.visit.patientName}, ${detail.visit.visitNo}`}
          onClose={() => setOpenId(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setOpenId(null)}>Close</Button>
              {can(PERM.BILLING_COLLECT) && detail.st.balance > 0 && (
                <Button variant="primary" onClick={() => navigate(`/${user.hospitalSlug}/cashier?visit=${detail.id}`)}>Collect payment</Button>
              )}
            </>
          }
        >
          <div className="bill-lines">
            {detail.st.lines.map((l) => (
              <div key={l.id} className="bill-line">
                <span className="grow"><span className="r-title">{l.label}</span>{l.qty > 1 && <span className="r-sub">{l.qty} x {naira(l.unitPrice)}</span>}{l.taxClass === 'standard' && <span className="r-sub">Standard-rated (VAT applies)</span>}</span>
                <span className="tabular">{naira(l.amount)}</span>
                {can(PERM.BILLING_EDIT) && detail.visit.charges?.some((charge) => charge.id === l.id && charge.source !== 'diagnostics' && !charge.source?.startsWith('visit-routing')) && <Button size="sm" variant="danger" onClick={() => setChargeToRemove(detail.visit.charges.find((charge) => charge.id === l.id))}>Remove</Button>}
              </div>
            ))}
          </div>
          {can(PERM.BILLING_EDIT) && <div className="stack-gap mt-2">
            <div className="section-label">Edit bill items</div>
            <Field label="Item description" htmlFor="bill-item-label"><Input id="bill-item-label" value={chargeLabel} onChange={(event) => setChargeLabel(event.target.value)} /></Field>
            <Field label="Amount" htmlFor="bill-item-amount"><Input id="bill-item-amount" inputMode="decimal" value={chargeAmount} onChange={(event) => setChargeAmount(event.target.value)} /></Field>
            <Field label="VAT class" htmlFor="bill-item-tax" hint="Medical services and products are zero-rated. Use Standard for non-medical items, as your accountant advises.">
              <Select id="bill-item-tax" value={chargeTaxClass} onChange={(event) => setChargeTaxClass(event.target.value)}>
                {Object.entries(TAX_CLASSES).map(([key, item]) => <option key={key} value={key}>{item.label}{key === 'standard' ? ' (VAT applies)' : ''}</option>)}
              </Select>
            </Field>
            <Button variant="secondary" onClick={() => addBillItem(detail.visit)}>Add item to bill</Button>
          </div>}
          <div className="bill-totals">
            <div><span>Subtotal</span><span>{naira(detail.st.subtotal)}</span></div>
            <TaxBreakdown totals={detail.st} />
            <div className="strong"><span>Total</span><span>{naira(detail.st.total)}</span></div>
            <div><span>Paid</span><span>{naira(detail.st.paid)}</span></div>
            {detail.st.hmo > 0 && <div><span>Billed to HMO</span><span>{naira(detail.st.hmo)}</span></div>}
            {detail.st.credit > 0 && <div><span>Credit</span><span>{naira(detail.st.credit)}</span></div>}
            <div className={`due ${detail.st.balance > 0 ? 'owing' : 'clear'}`}><span>Balance</span><span>{naira(detail.st.balance)}</span></div>
          </div>

          <div className="section-label">Payment history</div>
          {syncIssues.filter((entry) => entry.payload.visitId === detail.id).map((entry) => (
            <div className="status-crit settled-note" key={entry.opId}>{entry.payload.receiptNo || 'Payment'} · {entry.error || 'Saved locally. Sync needs attention.'}</div>
          ))}
          {detail.pays.length === 0 ? (
            <div className="text-muted">No payments recorded yet.</div>
          ) : (
            detail.pays
              .slice()
              .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
              .map((p) => {
                const pending = isPendingPayment(p)
                const max = p.type === 'payment' && !p.syncConflict ? refundable(p, detail.pays) : 0
                return (
                  <div key={p.id} className="row-line">
                    <span className="grow">
                      <span className="r-title">
                        {pending ? <Pill tone="pending" dot={false}>Awaiting confirmation</Pill> : p.receiptNo} {p.type === 'refund' && <Pill tone="failed" dot={false}>{p.reversal ? 'POS reversal' : 'Refund'}</Pill>}
                      </span>
                      <span className="r-sub">
                        {formatDateTime(p.createdAt)} · {(Array.isArray(p.methods) ? p.methods : []).map((m) => [METHOD_LABEL[m.method] || m.method, m.reference && `ref. ${m.reference}`].filter(Boolean).join(' · ')).join(', ')} · {p.cashierName}
                        {p.reason ? ` · ${p.reason}` : ''}
                      </span>
                    </span>
                    <span className={`tabular fw-600 ${p.type === 'refund' ? 'text-critical' : ''}`}>{p.type === 'refund' ? '-' : ''}{naira(p.amount)}</span>
                    {p.syncConflict ? null : pending ? (
                      can(PERM.BILLING_COLLECT) && <Button size="sm" onClick={() => setVerifying(p)}>Verify payment</Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setReceipt(p)}>Reprint</Button>
                    )}
                    {can(PERM.BILLING_REFUND) && max > 0 && (p.methods || []).some((method) => method.method === 'pos') && (
                      <Button size="sm" variant="ghost" onClick={() => startRefund(p, detail.pays, true)}>Record POS reversal</Button>
                    )}
                    {can(PERM.BILLING_REFUND) && max > 0 && (
                      <Button size="sm" variant="danger" onClick={() => startRefund(p, detail.pays)}>Refund</Button>
                    )}
                  </div>
                )
              })
          )}
        </Modal>
      )}

      {verifying && (
        <ConfirmDialog title="Confirm this payment?"
          message={`Verify ${naira(verifying.amount)} for ${verifying.patientName} against reference ${verifying.methods[0].reference} in the hospital account or on the POS terminal.`}
          confirmLabel="Confirm and record" busy={busy} onConfirm={confirmTransfer} onCancel={() => setVerifying(null)} />
      )}

      {refunding && !refundConfirm && (
        <Modal
          title={`${refunding.reversal ? 'Record confirmed POS reversal for' : 'Refund'} ${refunding.payment.receiptNo}`}
          onClose={() => setRefunding(null)}
          actions={
            <>
              <Button variant="ghost" onClick={() => setRefunding(null)}>Cancel</Button>
              <Button variant="danger-solid" onClick={reviewRefund}>Review refund</Button>
            </>
          }
        >
          <div className="stack-gap">
            <Field label="Amount to refund" htmlFor="rf-amount" hint={`Up to ${naira(refunding.max)}`}>
              <Input id="rf-amount" inputMode="decimal" value={refundForm.amount} onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })} />
            </Field>
            <Field label="Refund method" htmlFor="rf-method">
              <Select id="rf-method" disabled={refunding.reversal} value={refundForm.method} onChange={(e) => setRefundForm({ ...refundForm, method: e.target.value })}>
                {['cash', 'pos', 'transfer'].map((m) => (
                  <option key={m} value={m}>{METHOD_LABEL[m]}</option>
                ))}
              </Select>
            </Field>
            <Field label="Reason" htmlFor="rf-reason" required error={refundError}>
              <Textarea id="rf-reason" value={refundForm.reason} onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })} />
            </Field>
          </div>
        </Modal>
      )}

      {refunding && refundConfirm && (
        <ConfirmDialog
          destructive
          title={refunding.reversal ? 'Record this confirmed POS reversal?' : 'Refund this payment?'}
          message={<p>{naira(Number(String(refundForm.amount).replace(/,/g, '')))} {refunding.reversal ? 'will be recorded as already reversed on the terminal for' : 'will be recorded as refunded to'} <b>{refunding.payment.patientName}</b>.</p>}
          confirmLabel={refunding.reversal ? 'Record reversal' : 'Record refund'}
          busy={busy}
          onConfirm={doRefund}
          onCancel={() => setRefundConfirm(false)}
        />
      )}

       {chargeToRemove && detail && <ConfirmDialog title="Remove this bill item?" message={<p>Remove <b>{chargeToRemove.label}</b> from {detail.visit.patientName}&apos;s bill? This change will be recorded in the audit trail.</p>} confirmLabel="Remove item" onConfirm={() => removeBillItem(detail.visit, chargeToRemove)} onCancel={() => setChargeToRemove(null)} />}

      {receipt && <ReceiptView payment={receipt} hospital={hospital} onClose={() => setReceipt(null)} />}
    </>
  )
}
