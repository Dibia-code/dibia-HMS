import TrainingPayments, {TrainingTransfer} from './TrainingPayments'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useRecordView } from '@/hooks/useRecordView'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { useToast, usePageHeader, Button, Card, CardHead, Field, Input, Pill, PayToggle, ConfirmDialog, EmptyState, Icon } from '@/components'
import { isPendingPayment, settlement, BILL_STATUS, METHOD_LABEL } from '@/lib/billing'
import { TaxBreakdown } from './TaxBreakdown'
import { STATUS_BY_KEY } from '@/lib/hospital'
import { naira, relativeTime } from '@/lib/format'
import { ReceiptView } from './Receipt'

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'pos', label: 'POS / card' },
  { value: 'transfer', label: 'Bank transfer' },
  { value: 'hmo', label: 'HMO' },
  { value: 'split', label: 'Split' },
]
const SPLIT_METHODS = ['cash', 'pos', 'transfer', 'hmo']

const needsReference = (method) => method === 'transfer' || method === 'pos'

function ElectronicReference({ method, id, value, onChange }) {
  return (
    <Field label={method === 'transfer' ? 'Bank transfer reference' : 'POS transaction reference'} htmlFor={id}
      hint={method === 'transfer' ? 'Check the credit in the hospital account or with accounts before recording.' : 'Check that the terminal shows an approved transaction.'}>
      <Input id={id} value={value || ''} onChange={(event) => onChange(event.target.value)} maxLength={100} autoComplete="off" />
    </Field>
  )
}

const money = (v) => {
  const n = Number(String(v).replace(/,/g, ''))
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0
}

export default function CashierPage() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const { hospital, config } = useHospital()
  const pharmacyStaff = (user?.roles || []).some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))
  const collectionBlocked = !config.pharmacyCollectPayments && pharmacyStaff && !can(PERM.SETTINGS_MANAGE)
  const [params, setParams] = useSearchParams()

  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])

  const [query, setQuery] = useState('')
  const [method, setMethod] = useState('cash')
  const [amount, setAmount] = useState('')
  const [reference, setReference] = useState('')
  const submitting = useRef(false)
  const [tendered, setTendered] = useState('')
  const [split, setSplit] = useState([{ method: 'cash', amount: '' }, { method: 'pos', amount: '' }])
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)

  usePageHeader({ title: 'New payment', subtitle: 'Find the patient, review the bill, collect payment' }, [])

  const visitId = params.get('visit')
  const paymentsByVisit = useMemo(() => {
    const map = new Map()
    for (const p of payments || []) {
      if (!map.has(p.visitId)) map.set(p.visitId, [])
      map.get(p.visitId).push(p)
    }
    return map
  }, [payments])

  const rows = useMemo(
    () =>
      (visits || []).map((v) => ({ visit: v, st: settlement(v, paymentsByVisit.get(v.id) || [], config) })),
    [visits, paymentsByVisit, config],
  )

  const owing = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      .filter((r) => r.st.balance > 0)
      .filter((r) => !q || `${r.visit.patientName} ${r.visit.dibiaId} ${r.visit.visitNo}`.toLowerCase().includes(q))
      .sort((a, b) => {
        const ac = a.visit.status === 'at_cashier' ? 0 : 1
        const bc = b.visit.status === 'at_cashier' ? 0 : 1
        return ac - bc || new Date(b.visit.openedAt) - new Date(a.visit.openedAt)
      })
  }, [rows, query])

  const advanceable = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      .filter((r) => r.visit.status !== 'closed' && r.st.status === 'empty')
      .filter((r) => !q || `${r.visit.patientName} ${r.visit.dibiaId} ${r.visit.visitNo}`.toLowerCase().includes(q))
  }, [rows, query])

  const current = rows.find((r) => r.visit.id === visitId) || null
  const st = current?.st
  const visit = current?.visit
  useRecordView(visit ? { recordType: 'bill', recordId: visit.id, patientId: visit.patientId, patientName: visit.patientName, label: `bill ${visit.visitNo}` } : null)
  const pendingPayments = (paymentsByVisit.get(visitId) || []).filter(isPendingPayment)
  const due = st?.balance || 0
  const advance = !!current && st.total === 0 && visit.status !== 'closed'

  useEffect(() => {
    if (!current) return
    setAmount(current.st.total === 0 ? '' : String(due))
    setTendered('')
    setReference('')
    setMethod(METHODS.find((option) => option.value !== 'split' && config.paymentMethods[option.value] !== false)?.value || 'cash')
    setSplit([{ method: 'cash', amount: '' }, { method: 'pos', amount: '' }])
  }, [visitId, due]) // eslint-disable-line react-hooks/exhaustive-deps

  function select(id) {
    setParams(id ? { visit: id } : {})
  }

  const collect = advance ? money(amount) : Math.min(money(amount), due)
  const splitTotal = split.reduce((s, r) => s + money(r.amount), 0)
  const change = method === 'cash' && money(tendered) > collect ? money(tendered) - collect : 0

  let problem = ''
  if (current) {
    if (collect <= 0) problem = 'Enter the amount to collect'
    else if (!advance && money(amount) > due + 0.001) problem = 'Amount is more than the balance due'
    else if (advance && (method === 'hmo' || (method === 'split' && split.some((r) => r.method === 'hmo' && money(r.amount) > 0)))) problem = 'HMO cannot be used for an advance payment'
    else if (method === 'hmo' && !visit.hmo) problem = 'This patient has no HMO cover on file'
    else if (method === 'cash' && tendered && money(tendered) < collect) problem = 'Amount tendered is less than the amount to collect'
    else if (method !== 'split' && config.paymentMethods[method] === false) problem = 'Choose an enabled payment method'
    else if (needsReference(method) && !reference.trim()) problem = 'Enter the confirmed transaction reference'
    else if (method === 'split') {
      if (split.some((row) => money(row.amount) < 0)) problem = 'Split amounts must be positive'
      else if (split.some((row) => money(row.amount) > 0 && config.paymentMethods[row.method] === false)) problem = 'Choose enabled methods for the split payment'
      else if (split.some((row) => money(row.amount) > 0 && needsReference(row.method) && !row.reference?.trim())) problem = 'Enter a confirmed reference for each POS or transfer amount'
      else if (Math.abs(splitTotal - collect) > 0.005) problem = `Split amounts must add up to ${naira(collect)}`
      else if (split.some((r) => r.method === 'hmo' && money(r.amount) > 0) && !visit.hmo) problem = 'This patient has no HMO cover on file'
    }
  }

  const isFull = advance || collect >= due - 0.005

  if (!can(PERM.BILLING_VIEW)) return <EmptyState title="Patient billing access required" hint="Ask your hospital administrator to review your billing permissions." />

  if (collectionBlocked) return <div className="card"><div className="section-label">Pharmacy payment collection is disabled</div><p className="text-muted">The hospital admin has assigned patient bill payments to Cashier staff.</p></div>

  function methodsToRecord() {
    const entries = method === 'split' ? split : [{ method, amount: collect, reference }]
    return entries.filter((entry) => money(entry.amount) > 0).map((entry) => ({
      method: entry.method,
      amount: money(entry.amount),
      ...(needsReference(entry.method) ? { reference: entry.reference.trim(), verification: 'manual' } : {}),
    }))
  }

  const canSavePending = !advance && needsReference(method) && !problem && pendingPayments.length === 0

  async function submit() {
    const pending = confirm === 'pending'
    if (submitting.current || !current || problem || (pending && !canSavePending)) return
    submitting.current = true
    setBusy(true)
    try {
      const methods = methodsToRecord()
      const record = await repo.recordPayment({
        tendered:method==='cash' && tendered ? money(tendered) : undefined,
        visit,
        methods: pending ? methods.map(({ method, amount, reference }) => ({ method, amount, reference })) : methods,
        pending,
        advance,
        config,
        expectedBalance: due,
        actorId: user.userId,
        cashierName: user.name,
      })
      setConfirm(null)
      if (pending) {
        toast.success('Saved for verification. The bill is still outstanding.')
        return
      }
      setReceipt(record)
      toast.success(advance ? 'Advance payment recorded' : isFull ? 'Payment collected' : 'Part-payment recorded')
    } catch (err) {
      toast.error(err.message || 'Could not record the payment')
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  return (
    <>
      {import.meta.env.VITE_DIBIA_STAGING === 'true' && !current && <TrainingPayments />}
      {import.meta.env.VITE_DIBIA_STAGING === 'true' && current && due>0 && <TrainingTransfer key={visit.id} visitId={visit.id} />}
      {!current && (
        <>
          <Card className="mb-3">
            <div className="search-box">
              <Icon name="search" />
              <input
                aria-label="Find patient"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by patient name, Dibia ID or visit number"
                autoFocus
              />
            </div>
          </Card>

          <div className="section-label">Awaiting payment</div>
          {owing.length === 0 ? (
            <EmptyState icon="payment" title="No outstanding bills" hint="New bills appear here as patients are registered and charged." />
          ) : (
            owing.map(({ visit: v, st: s }) => {
              const q = STATUS_BY_KEY[v.status]
              return (
                <button key={v.id} type="button" className={`bill-pick status-${BILL_STATUS[s.status].row || 'none'}`} onClick={() => select(v.id)}>
                  <span className="grow">
                    <span className="r-title">{v.patientName}</span>
                    <span className="r-sub">{v.dibiaId} · {v.visitNo} · opened {relativeTime(v.openedAt)}</span>
                  </span>
                  {q && v.status !== 'closed' && <Pill tone={q.tone}>{q.label}</Pill>}
                  <span className="bill-amt">{naira(s.balance)}</span>
                  <Icon name="chevronRight" />
                </button>
              )
            })
          )}

          {advanceable.length > 0 && (
            <>
              <div className="section-label">Open visits with no charges yet</div>
              {advanceable.map(({ visit: v }) => (
                <button key={v.id} type="button" className="bill-pick status-none" onClick={() => select(v.id)}>
                  <span className="grow">
                    <span className="r-title">{v.patientName}</span>
                    <span className="r-sub">{v.dibiaId} · {v.visitNo} · take an advance payment</span>
                  </span>
                  <Icon name="chevronRight" />
                </button>
              ))}
            </>
          )}
        </>
      )}

      {current && (
        <div className="cashier-grid">
          <div>
            <Card className={`mb-2 status-${BILL_STATUS[st.status].row || 'none'}`}>
              <div className="row-between wrap">
                <div>
                  <div className="fw-600" style={{ fontSize: 18 }}>{visit.patientName}</div>
                  <div className="text-muted">{visit.dibiaId} · {visit.visitNo}</div>
                  {visit.type === 'inpatient' && (
                    <div className="text-muted">Inpatient · {[visit.admission?.ward, visit.admission?.bed].filter(Boolean).join(' · ') || 'Placement pending'}</div>
                  )}
                </div>
                <div className="row">
                  {st.waived>0 && <Pill>Waived {naira(st.waived)}</Pill>}
                  {visit.hmo && <Pill tone="info" dot={false}>{visit.hmo.scheme || 'HMO'}{visit.hmo.memberId ? ` · ${visit.hmo.memberId}` : ''}</Pill>}
                  <Pill tone={BILL_STATUS[st.status].tone}>{BILL_STATUS[st.status].label}</Pill>
                  <Button variant="quiet" onClick={() => select(null)}>Change patient</Button>
                </div>
              </div>
            </Card>

            <Card>
              <CardHead title="Bill" />
              {st.lines.length === 0 ? (
                <div className="empty-row">No charges have been logged for this visit yet.</div>
              ) : (
                <div className="bill-lines">
                  {st.lines.map((l) => (
                    <div key={l.id} className="bill-line">
                      <span className="grow">
                        <span className="r-title">{l.label}</span>
                        {l.qty > 1 && <span className="r-sub">{l.qty} x {naira(l.unitPrice)}</span>}
                        {l.taxClass === 'standard' && <span className="r-sub">Standard-rated (VAT applies)</span>}
                      </span>
                      <span className="tabular">{naira(l.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="bill-totals">
                <div><span>Subtotal</span><span>{naira(st.subtotal)}</span></div>
                <TaxBreakdown totals={st} />
                <div className="strong"><span>Total</span><span>{naira(st.total)}</span></div>
                {st.paid > 0 && <div><span>Paid so far</span><span>{naira(st.paid)}</span></div>}
                {st.hmo > 0 && <div><span>Billed to HMO</span><span>{naira(st.hmo)}</span></div>}
                <div className={`due ${due > 0 ? 'owing' : 'clear'}`}><span>Balance due</span><span>{naira(due)}</span></div>
              </div>
            </Card>
          </div>

          <Card className="pay-card">
            <CardHead title="Collect payment" />
            {pendingPayments.length > 0 && (
              <div className="status-info settled-note">
                Awaiting confirmation for {naira(pendingPayments.reduce((sum, payment) => sum + payment.amount, 0))}.
                {' '}Check <a href={`/${user.hospitalSlug}/bills`}>Bills and receipts</a> before collecting again.
              </div>
            )}
            {due <= 0 && !advance ? (
              <div className="status-ok settled-note">This bill is settled.</div>
            ) : (
              <>
                <div className="field">
                  <label id="pm-label">Payment method</label>
                  <PayToggle options={METHODS.filter((m) => m.value === 'split' || config.paymentMethods[m.value] !== false)} value={method} onChange={(value) => { setMethod(value); setReference('') }} />
                </div>

                <div className="stack-gap mt-2">
                  <Field label={advance ? 'Advance amount' : 'Amount to collect'} htmlFor="amount" hint={advance ? 'Kept against this visit and used when charges are added.' : isFull ? 'Full balance' : `Part-payment. ${naira(due - collect)} will remain outstanding.`}>
                    <Input id="amount" inputMode="decimal" value={amount} placeholder={!advance ? String(due) : ''} onChange={(e) => setAmount(e.target.value)} onKeyDown={(e) => { if ((e.key === 'Enter' || e.key === 'Tab') && !amount && !advance) setAmount(String(due)) }} />
                  </Field>

                  {method === 'cash' && (
                    <>
                      <Field label="Amount tendered" htmlFor="tendered" hint="Enter the cash received to calculate change.">
                        <Input id="tendered" inputMode="decimal" value={tendered} onChange={(e) => setTendered(e.target.value)} />
                      </Field>
                      {tendered && <div className={money(tendered) < collect ? 'status-crit settled-note' : 'status-ok settled-note'}>{money(tendered) < collect ? `Short by ${naira(collect - money(tendered))}` : change > 0 ? `Change to give: ${naira(change)}` : 'Exact amount received'}</div>}
                    </>
                  )}

                  {needsReference(method) && <ElectronicReference method={method} id="payment-reference" value={reference} onChange={setReference} />}

                  {method === 'hmo' && (
                    <div className={visit.hmo ? 'status-info settled-note' : 'status-crit settled-note'}>
                      {visit.hmo ? `This amount is billed to ${visit.hmo.scheme || 'HMO'} as a receivable. For a bill shared between HMO and cash, choose Split and enter each amount separately.` : 'No HMO cover was recorded at reception for this visit.'}
                    </div>
                  )}

                  {method === 'split' && (
                    <div className="stack-gap">
                      {visit.hmo && <div className="status-info settled-note">Enter the HMO-approved portion and the patient share separately. HMO amounts are tracked as receivables; cash and other methods are recorded as collected. The split must equal the amount being settled.</div>}
                      {split.map((row, i) => (
                        <div key={i} className="stack-gap">
                          <div className="split-row">
                            <select
                              className="select"
                              aria-label={`Split method ${i + 1}`}
                              value={row.method}
                              onChange={(e) => setSplit(split.map((r, j) => (j === i ? { ...r, method: e.target.value, reference: '' } : r)))}
                            >
                              {SPLIT_METHODS.filter((m) => config.paymentMethods[m] !== false).map((m) => (
                                <option key={m} value={m}>{METHOD_LABEL[m]}</option>
                              ))}
                            </select>
                            <input
                              className="input"
                              inputMode="decimal"
                              aria-label={`Split amount ${i + 1}`}
                              placeholder="0.00"
                              value={row.amount}
                              onChange={(e) => setSplit(split.map((r, j) => (j === i ? { ...r, amount: e.target.value } : r)))}
                            />
                          </div>
                          {needsReference(row.method) && money(row.amount) > 0 && (
                            <ElectronicReference method={row.method} id={`split-reference-${i}`} value={row.reference}
                              onChange={(value) => setSplit(split.map((entry, index) => index === i ? { ...entry, reference: value } : entry))} />
                          )}
                        </div>
                      ))}
                      <div className="row wrap">
                        <Button size="sm" variant="quiet" icon="plus" onClick={() => setSplit([...split, { method: 'transfer', amount: '' }])}>Add method</Button>
                        {split.length > 1 && <Button size="sm" variant="ghost" onClick={() => { setMethod('cash'); setSplit([{ method: 'cash', amount: '' }, { method: 'pos', amount: '' }]) }}>Cancel split</Button>}
                        <span className="text-muted spacer">Entered {naira(splitTotal)} of {naira(collect)}</span>
                      </div>
                    </div>
                  )}
                </div>

                {problem && <div className="pay-problem">{problem}</div>}

                <div className="stack-gap mt-2">
                  <Button variant="primary" size="lg" block disabled={!!problem || !isFull} onClick={() => setConfirm('full')}>
                    {advance ? 'Take advance payment' : 'Collect payment'}
                  </Button>
                  {needsReference(method) && !advance && (
                    <Button variant="ghost" block disabled={!canSavePending} onClick={() => setConfirm('pending')}>
                      Save as pending
                    </Button>
                  )}
                  {!advance && (
                    <Button variant="ghost" block disabled={!!problem || isFull} onClick={() => setConfirm('part')}>
                      Record part-payment
                    </Button>
                  )}
                </div>
              </>
            )}
          </Card>
        </div>
      )}

      {confirm && current && (
        <ConfirmDialog
          title={confirm === 'pending' ? 'Save for verification?' : advance ? 'Take this advance payment?' : confirm === 'full' ? 'Collect this payment?' : 'Record this part-payment?'}
          message={
            <>
              <p>
                {naira(collect)} from <b>{visit.patientName}</b>
                {method === 'split' ? ' across several methods' : ` by ${METHOD_LABEL[method]}`}.
              </p>
              {confirm === 'pending' && <p className="mt-1">The bill stays outstanding. Confirm the credit later in Bills and receipts.</p>}
              {confirm !== 'pending' && !problem && methodsToRecord().filter((entry) => entry.reference).map((entry, index) => (
                <p key={index} className="mt-1">Confirm {METHOD_LABEL[entry.method]} of <b>{naira(entry.amount)}</b> against reference <b>{entry.reference}</b>.</p>
              ))}
              {problem && <p className="mt-1">{problem}</p>}
              {confirm === 'part' && <p className="mt-1">Balance after this payment: <b>{naira(due - collect)}</b>.</p>}
            </>
          }
          confirmLabel={confirm === 'pending' ? 'Save as pending' : (needsReference(method) || (method === 'split' && split.some((row) => needsReference(row.method) && money(row.amount) > 0))) ? 'Confirm and record' : advance ? 'Take payment' : confirm === 'full' ? 'Collect payment' : 'Record part-payment'}
          busy={busy}
          onConfirm={submit}
          onCancel={() => setConfirm(null)}
        />
      )}

      {receipt && (
        <ReceiptView
          payment={receipt}
          hospital={hospital}
          onClose={() => { setReceipt(null); select(null) }}
          onDone={() => { setReceipt(null); select(null) }}
          doneLabel="New payment"
        />
      )}
    </>
  )
}
