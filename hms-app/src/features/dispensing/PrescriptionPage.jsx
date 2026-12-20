import { allergySource } from '@/lib/interactions'
import { useMemo, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useRecordView } from '@/hooks/useRecordView'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { useToast, usePageHeader, Button, Card, Pill, Modal, Select, Input, Field, EmptyState } from '@/components'
import { summarise } from '@/lib/stock'
import { settlement } from '@/lib/billing'
import { checkFlags, medicationAlerts } from '@/lib/interactions'
import { activeMedicines } from '@/lib/activeMedicines'
import { naira, formatDate, formatDateTime } from '@/lib/format'
import { encounterDiagnosis } from '@/lib/consultationRecord'
import { ApprovalModal } from './ApprovalModal'
import { LabelSheet } from './LabelSheet'
import { DispensingSummary } from './DispensingSummary'

export default function PrescriptionPage() {
  const { id } = useParams()
  const { user, can } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const navigate = useNavigate()
  const { hospital, config } = useHospital()

  const { data: rx } = useLiveQuery(() => repo.get('prescriptions', id), [repo, id])
  const { data: patient } = useLiveQuery(() => (rx ? repo.get('patients', rx.patientId) : null), [repo, rx?.patientId])
  useRecordView(rx ? { recordType: 'prescription', recordId: rx.id, patientId: rx.patientId, patientName: rx.patientName, label: 'prescription and dispensing record' } : null)
  const { data: products } = useLiveQuery(() => repo.list('products'), [repo])
  const { data: batches } = useLiveQuery(() => repo.list('batches'), [repo])
  const { data: dispensings } = useLiveQuery(() => repo.list('dispensings'), [repo])
  const { data: prescriptions } = useLiveQuery(() => repo.list('prescriptions'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])

  const { data: visit } = useLiveQuery(() => rx && repo.get('visits', rx.visitId), [repo, rx?.visitId])
  const { data: payments } = useLiveQuery(() => rx && repo.listByIndex('payments', 'by_visit', rx.visitId), [repo, rx?.visitId])
  const centralCashier = user.hospitalId === 'hosp_demo' && !config.pharmacyCollectPayments
  const balance = visit && payments ? settlement(visit, payments, config).balance : null

  const [showSummary, setShowSummary] = useState(false)
  const [cancelLine, setCancelLine] = useState(null)
  const [alt, setAlt] = useState({})
  const [qty, setQty] = useState({})
  const [pick, setPick] = useState({})
  const [suggest, setSuggest] = useState(null)
  const [untracked, setUntracked] = useState(null)
  const [approval, setApproval] = useState(null)
  const [outOfStock, setOutOfStock] = useState(null)
  const [labels, setLabels] = useState(null)
  const [busy, setBusy] = useState(false)

  usePageHeader(
    { title: 'Prescription', subtitle: rx ? `${rx.patientName} · ${rx.dibiaId}` : '', actions: <Button variant="ghost" onClick={() => navigate(`/${user.hospitalSlug}/dispensing`)}>Back to queue</Button> },
    [rx?.patientName],
  )

  const sums = useMemo(() => new Map((products || []).map((p) => [p.id, summarise(p, batches || [], config.expiryWindows)])), [products, batches, config.expiryWindows])
  const byId = useMemo(() => new Map((products || []).map((p) => [p.id, p])), [products])

  const mine = useMemo(() => (dispensings || []).filter((d) => d.prescriptionId === id), [dispensings, id])
  const earlier = useMemo(
    () => (dispensings || []).filter((d) => rx && d.visitId === rx.visitId && d.prescriptionId !== id).map((d) => byId.get(d.productId)?.genericName || d.drugName),
    [dispensings, rx, id, byId],
  )

  const pendingCharges = useMemo(() => (visit?.charges || []).filter((charge) =>
    charge.prescriptionId === id && !charge.dispensingId
  ), [visit, id])

  function resolve(line) {
    const chosen = alt[line.id] ? byId.get(alt[line.id]) : null
    if (chosen) return chosen
    if (line.productId && byId.get(line.productId)) return byId.get(line.productId)
    const n = line.drugName.toLowerCase()
    return (products || []).find((p) => !p.archived && (p.name.toLowerCase() === n || (p.genericName || '') === n)) || null
  }

  const flagsByLine = useMemo(() => {
    if (!rx) return {}
    const drugs = (Array.isArray(rx.lines) ? rx.lines : []).map((l) => {
      const billed = pendingCharges.find((charge) => charge.lineId === l.id)
      const productId = billed?.productId || alt[l.id] || l.productId
      const product = (productId && byId.get(productId)) || (products || []).find((item) => item.name.toLowerCase() === l.drugName.toLowerCase())
      return { name: l.drugName, generic: product?.genericName || product?.name || l.drugName }
    })
    // The patient's other active medicines: pending/recent prescriptions, ward orders, home medicines,
    // plus anything already dispensed on this visit.
    const current = [
      ...activeMedicines({ patientId: rx.patientId, prescriptions: prescriptions || [], visits: visits || [], products: products || [], excludePrescriptionId: rx.id }),
      ...earlier.map((name) => ({ name, source: 'dispensed earlier this visit' })),
    ]
    const alerts = medicationAlerts({ allergies: allergySource(patient), drugs, current })
    const map = {}
    for (const alert of alerts) {
      for (const drug of alert.drugs) (map[rx.lines.find((l) => l.drugName === drug)?.id] ||= []).push({ ...alert, drug })
    }
    return map
  }, [rx, patient, products, alt, earlier, byId, pendingCharges, prescriptions, visits])

  function info(line) {
    const billed = pendingCharges.filter((c) => c.lineId === line.id)
    const product = billed.length ? byId.get(billed[0].productId) : resolve(line)
    const s = product ? sums.get(product.id) : null
    const remaining = line.qty - (line.dispensedQty || 0)
    const done = ['done', 'cancelled', 'out_of_stock'].includes(line.status)
    const sellable = s?.sellable ?? 0
    const expiredOnly = !!s && sellable === 0 && s.expiredQty > 0
    const chosenBatch = pick[line.id] ? s?.batches.find((b) => b.id === pick[line.id]) : null
    const fefo = s?.fefo[0] || null
    const overridesFefo = !!chosenBatch && fefo && chosenBatch.id !== fefo.id
    // Expired stock is a hard stop: it never counts as available.
    const available = chosenBatch ? chosenBatch.balance : sellable
    const maxQty = Math.min(remaining, available)
    return { line, product, s, remaining, done, billed, sellable, expiredOnly, chosenBatch, fefo, overridesFefo, maxQty, flags: flagsByLine[line.id] || [], substituted: !!product && !!line.productId && product.id !== line.productId }
  }

  function ask(items) {
    return new Promise((resolveFn) => setApproval({ items, resolve: resolveFn }))
  }

  // One override record per approved alert, for the dispensing record and the audit trail.
  function overridesFor(decided, approver, { flags = [], controlled = false, fefo = false, productName }) {
    const byKey = new Map(decided.map((item) => [item.key, item]))
    const entry = (kind, message, key) => ({ kind, message, reason: byKey.get(key)?.reason || '', by: approver.name, approverId: approver.id, at: new Date().toISOString() })
    return [
      ...(controlled ? [entry('controlled', `${productName} is a controlled drug`, `controlled|${productName}`)] : []),
      ...(fefo ? [entry('fefo', `${productName}: not the earliest-expiry batch`, `fefo|${productName}`)] : []),
      ...flags.map((f) => entry(f.kind, f.message, f.id)),
    ]
  }

  async function markOutOfStock() {
    setBusy(true)
    try {
      await repo.markLineOutOfStock({ prescriptionId: rx.id, lineId: outOfStock.line.id, reason: outOfStock.reason, actor: { id: user.userId, name: user.name } })
      toast.success(`${outOfStock.line.drugName} marked out of stock`)
      setOutOfStock(null)
    } catch (err) {
      toast.error(err.message || 'Could not mark the line out of stock')
    } finally {
      setBusy(false)
    }
  }

  async function updateCharge(plan, cancel = false) {
    setBusy(true)
    try {
      const args = { prescriptionId: rx.id, lineId: plan.line.id, actor: { id: user.userId, name: user.name } }
      if (cancel) {
        await repo.cancelPharmacyCharge(args)
        setCancelLine(null)
        toast.success('Charge cancelled. The cashier can review any resulting credit.')
      } else {
        await repo.preparePharmacyCharge({
          ...args, productId: plan.product.id, forceBatchId: plan.chosenBatch?.id,
          qty: Math.min(Number(qty[plan.line.id]) || plan.maxQty, plan.maxQty),
        })
        toast.success('Medicine added to the cashier bill')
      }
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function run(lineIds) {
    const plans = lineIds.map((lid) => info(rx.lines.find((l) => l.id === lid))).filter((p) => !p.done && p.product && (p.billed.length ? balance === 0 : !centralCashier && p.maxQty > 0))
    if (!plans.length) return toast.info('Nothing to dispense on those lines')
    const needs = []
    for (const p of plans) {
      if (p.product.controlled) needs.push({ id: `controlled|${p.product.name}`, kind: 'controlled', text: `${p.product.name} is a controlled drug` })
      for (const f of p.flags) {
        // One alert can touch two lines on this prescription; ask about it once.
        if (!needs.some((item) => item.id === f.id)) needs.push({ id: f.id, kind: f.kind, text: f.message })
      }
      if (!p.billed.length && p.overridesFefo) needs.push({ id: `fefo|${p.product.name}`, kind: 'fefo', text: `${p.product.name}: batch ${p.chosenBatch.batchNo} is not the earliest-expiry batch (${p.fefo.batchNo}).` })
    }
    let approver = null
    let decided = []
    if (needs.length) {
      const result = await ask(needs)
      if (!result) return
      approver = result.approver
      decided = result.items
    }
    setBusy(true)
    const records = []
    // An alert can touch two lines; it is audited once, on the first line dispensed.
    const audited = new Set()
    try {
      for (const p of plans) {
        const n = p.billed.length ? p.billed.reduce((sum, c) => sum + c.qty, 0) : Math.min(Number(qty[p.line.id]) || p.maxQty, p.maxQty)
        const approvals = {}
        if (p.product.controlled) approvals.controlledBy = approver.name
        if (!p.billed.length && p.overridesFefo) approvals.fefoBy = approver.name
        if (approver) {
          const newFlags = p.flags.filter((f) => !audited.has(f.id))
          newFlags.forEach((f) => audited.add(f.id))
          approvals.overrides = overridesFor(decided, approver, { flags: newFlags, controlled: p.product.controlled, fefo: !p.billed.length && p.overridesFefo, productName: p.product.name })
          if (p.flags.length) approvals.flagOverride = { by: approver.name, reason: approvals.overrides.filter((o) => o.reason).map((o) => o.reason).join('; ') }
        }
        const out = await repo.dispenseLine({
          prescriptionId: rx.id,
          lineId: p.line.id,
          qty: n,
          productId: p.product.id,
          forceBatchId: p.chosenBatch?.id,
          approvals,
          config,
          flags: p.flags,
          substituted: p.substituted || !!alt[p.line.id],
          actor: { id: user.userId, name: user.name, roles:user.roles },
        })
        records.push(...out.records)
        if (out.short > 0) toast.info(`${p.product.name}: ${out.short} outstanding`)
      }
      toast.success('Dispensed')
      setLabels(records)
    } catch (err) {
      toast.error(err.message || 'Could not dispense')
    } finally {
      setBusy(false)
    }
  }

  function alternatives(line) {
    const current = resolve(line)
    const base = current || { genericName: line.drugName.toLowerCase(), category: '' }
    if (!patient || (flagsByLine[line.id] || []).some((flag) => flag.kind === 'allergy')) return []
    return (products || []).filter((p) => !checkFlags({ allergies: patient.allergies, drugs: [{ name: p.name, generic: p.genericName }] }).length && !p.archived && p.id !== current?.id && (sums.get(p.id)?.sellable || 0) > 0 && ((base.genericName && p.genericName === base.genericName) || (!base.genericName && base.category && p.category === base.category)))
  }

  async function runUntracked() {
    const { line, product, price, flags } = untracked
    let approvals = {}
    if (flags.length || product?.controlled) {
      const items = [
        ...(product?.controlled ? [{ id: `controlled|${product.name}`, kind: 'controlled', text: `${product.name} is a controlled drug` }] : []),
        ...flags.filter((f, k) => flags.findIndex((other) => other.id === f.id) === k).map((f) => ({ id: f.id, kind: f.kind, text: f.message })),
      ]
      const result = await ask(items)
      if (!result) return
      if (product?.controlled) approvals.controlledBy = result.approver.name
      approvals.overrides = overridesFor(result.items, result.approver, { flags, controlled: !!product?.controlled, productName: product?.name || line.drugName })
      if (flags.length) approvals.flagOverride = { by: result.approver.name, reason: approvals.overrides.filter((o) => o.reason).map((o) => o.reason).join('; ') }
    }
    setBusy(true)
    try {
      const out = await repo.dispenseUntracked({
        prescriptionId: rx.id, lineId: line.id, qty: line.qty - (line.dispensedQty || 0), productId: product?.id ?? null,
        drugName: line.drugName, unitPrice: price, approvals, flags, config, actor: { roles:user.roles, id: user.userId, name: user.name },
      })
      toast.success('Dispensed. Stock was not recorded for this drug.')
      setUntracked(null)
      setLabels(out.records)
    } catch (err) {
      toast.error(err.message || 'Could not dispense')
    } finally {
      setBusy(false)
    }
  }

  if (!rx) return <EmptyState icon="pill" title="Prescription not found" />

  const allInfo = (Array.isArray(rx.lines) ? rx.lines : []).map((l) => info(l))
  const ready = allInfo.filter((i) => !i.done && i.product && !i.billed.length && i.maxQty > 0)

  return (
    <>
      <Card className="mb-2">
        <div className="row-between wrap">
          <div>
            <div className="fw-600" style={{ fontSize: 18 }}>{rx.patientName}</div>
            <div className="text-muted">{rx.dibiaId} · Visit {rx.visitNo}</div>
            <div className="text-muted">Prescribed by {rx.prescriber || 'not recorded'} · {formatDateTime(rx.createdAt)}</div>
            {rx.source !== 'external' && <div><strong>Working diagnosis:</strong> {encounterDiagnosis(visit?.clinical, rx.encounterId) || 'Not recorded'}</div>}
            {!!rx.acknowledgedAlerts?.length && <div className="text-muted">Prescriber reviewed {rx.acknowledgedAlerts.length} safety alert{rx.acknowledgedAlerts.length === 1 ? '' : 's'} before sending. Check them below.</div>}
          </div>
          <div className="row">
            <Pill tone={rx.source === 'external' ? 'pending' : 'info'} dot={false}>{rx.source === 'external' ? 'Outside prescription' : 'Dibia prescription'}</Pill>
            {patient?.allergies && <Pill tone="interaction" dot={false}>Allergy: {patient.allergies}</Pill>}
          </div>
        </div>
      </Card>

      {centralCashier && <Card className="mb-2">Send available medicines to the cashier, then dispense once the visit bill is settled.</Card>}
      {allInfo.map((i) => {
        const { line, product, s } = i
        const border = i.flags.length ? 'interaction' : i.done ? 'ok' : !product || (i.sellable === 0 && !i.expiredOnly) ? 'crit' : i.expiredOnly ? 'crit' : i.sellable < i.remaining ? 'warn' : 'ok'
        return (
          <Card key={line.id} className={`rx-line status-${border}`}>
            <div className="rl-head">
              <div>
                <div className="fw-600" style={{ fontSize: 16 }}>{line.drugName}{product && product.name !== line.drugName ? ` (giving ${product.name})` : ''}</div>
                <div className="text-muted">{[line.dose, line.frequency, line.duration].filter(Boolean).join(' · ') || 'As directed'} · quantity {line.qty}</div>
              </div>
              <div className="rl-chips">
                {line.status === 'done' && <Pill tone="active">Dispensed {line.dispensedQty}</Pill>}
                {line.status === 'cancelled' && <Pill tone="inactive">Cancelled</Pill>}
                {line.status === 'out_of_stock' && <Pill tone="failed">Not supplied · out of stock</Pill>}
                {!i.done && line.status === 'partial' && <Pill tone="pending">{line.outstandingNote}</Pill>}
                {!i.done && !product && <Pill tone="failed">Not in inventory</Pill>}
                {!i.done && product && i.expiredOnly && <Pill tone="failed">Expired stock only</Pill>}
                {!i.done && product && !i.expiredOnly && i.sellable === 0 && <Pill tone="failed">Out of stock</Pill>}
                {!i.done && product && i.sellable > 0 && i.sellable >= i.remaining && <Pill tone="active">In stock · {i.sellable}</Pill>}
                {!i.done && product && i.sellable > 0 && i.sellable < i.remaining && <Pill tone="pending">Only {i.sellable} in stock</Pill>}
                {product?.controlled && <Pill tone="pending">Controlled drug</Pill>}
                {i.substituted || alt[line.id] ? <Pill tone="info" dot={false}>Substitution</Pill> : null}
                {i.flags.map((f, k) => <Pill key={k} tone="interaction">{f.kind === 'allergy' ? 'Allergy' : f.kind === 'duplicate' ? 'Duplicate' : 'Interaction'}</Pill>)}
              </div>
            </div>

            {i.flags.map((f, k) => <div key={k} className="rl-flag">{f.message}</div>)}

            {!i.done && i.billed.length > 0 && (
              <div className="rl-body">
                <div>{i.billed[0].label} · {i.billed.reduce((sum, c) => sum + c.qty, 0)} billed · {balance === 0 ? 'Visit bill settled' : 'Awaiting cashier payment'}</div>
                <div className="rl-actions">
                  <Button variant="ghost" disabled={busy} onClick={() => setCancelLine(i)}>Cancel charge</Button>
                  <Button variant="primary" disabled={busy || balance !== 0 || !patient || !product} onClick={() => run([line.id])}>Dispense billed quantity</Button>
                </div>
              </div>
            )}
            {!i.done && !i.billed.length && product && (
              <div className="rl-body">
                <div className="rl-batch">
                  {i.expiredOnly ? (
                    <span className="text-critical">Only expired batches remain. Expired stock cannot be dispensed. Suggest an alternative or mark the line out of stock.</span>
                  ) : i.fefo ? (
                    <span>First to dispense (earliest expiry): batch <b>{(i.chosenBatch || i.fefo).batchNo}</b>, expires {formatDate((i.chosenBatch || i.fefo).expiry)} · {naira((i.chosenBatch || i.fefo).price)} each</span>
                  ) : (
                    <span className="text-critical">No stock</span>
                  )}
                </div>
                <div className="rl-actions">
                  {s && s.fefo.length > 1 && (
                    <Select aria-label={`Batch for ${line.drugName}`} value={pick[line.id] || ''} onChange={(e) => setPick({ ...pick, [line.id]: e.target.value || null })}>
                      <option value="">Recommended batch</option>
                      {s.fefo.map((b) => <option key={b.id} value={b.id}>{b.batchNo} · exp {formatDate(b.expiry)} · {b.balance} left</option>)}
                    </Select>
                  )}
                  {i.maxQty > 0 && (
                    <Input aria-label={`Quantity for ${line.drugName}`} type="number" min="1" max={i.maxQty} value={qty[line.id] ?? i.maxQty} onChange={(e) => setQty({ ...qty, [line.id]: e.target.value })} style={{ width: 96 }} />
                  )}
                  {(i.sellable === 0 || i.sellable < i.remaining) && (
                    <Button variant="quiet" onClick={() => setSuggest(line)}>Suggest alternative</Button>
                  )}
                  {i.sellable === 0 && (
                    <Button variant="ghost" disabled={busy} onClick={() => setOutOfStock({ line, reason: i.expiredOnly ? 'Only expired stock in the pharmacy' : 'No stock in the pharmacy' })}>Mark as out of stock</Button>
                  )}
                  {centralCashier ? (
                    <Button variant="primary" disabled={busy || !patient || !visit || i.maxQty <= 0 || i.expiredOnly || i.overridesFefo || i.flags.length > 0} onClick={() => updateCharge(i)}>Send to cashier</Button>
                  ) : (
                    <Button variant="primary" disabled={busy || !patient || i.maxQty <= 0} onClick={() => run([line.id])}>
                      {i.maxQty > 0 && i.maxQty < i.remaining ? `Dispense ${i.maxQty}` : 'Dispense'}
                    </Button>
                  )}
                </div>
              </div>
            )}
            {!i.done && !i.billed.length && !product && (
              <div className="rl-body">
                <span className="text-muted">This drug is not in the pharmacy inventory.</span>
                <div className="rl-actions">
                  <Button variant="quiet" onClick={() => setSuggest(line)}>Suggest alternative</Button>
                  <Button variant="ghost" disabled={busy} onClick={() => setOutOfStock({ line, reason: 'Not stocked by this pharmacy' })}>Mark as out of stock</Button>
                  {!centralCashier && <Button variant="ghost" onClick={() => setUntracked({ line, product: null, price: '', flags: i.flags })}>Dispense without stock record</Button>}
                </div>
              </div>
            )}
            {!centralCashier && !i.done && !i.billed.length && product && i.sellable === 0 && !i.expiredOnly && (
              <div className="rl-body">
                <span className="text-muted">No stock is recorded. You can still hand it over and log that stock was not recorded.</span>
                <Button variant="ghost" onClick={() => setUntracked({ line, product, price: String(product.price || ''), flags: i.flags })}>Dispense without stock record</Button>
              </div>
            )}
          </Card>
        )
      })}

      <div className="row wrap mt-3">
        {!centralCashier && <Button variant="primary" size="lg" disabled={busy || !patient || ready.length === 0} onClick={() => run(ready.map((r) => r.line.id))}>Dispense all</Button>}
        <Button variant="ghost" icon="printer" disabled={!patient || !dispensings || !products || !batches || !visit} onClick={() => setShowSummary(true)}>Dispensing summary</Button>
        {mine.length > 0 && <Button variant="ghost" icon="printer" onClick={() => setLabels(mine)}>Labels for this prescription</Button>}
        {config.pharmacyCollectPayments && can(PERM.BILLING_COLLECT) && can(PERM.BILLING_VIEW) && <Button variant="ghost" icon="payment" onClick={() => navigate(`/${user.hospitalSlug}/cashier?visit=${rx.visitId}`)}>Collect payment</Button>}
      </div>

      {showSummary && <DispensingSummary rx={rx} records={mine} plans={rx.lines.map(info)} balance={balance} hospital={hospital} onClose={() => setShowSummary(false)} />}
      {cancelLine && (
        <Modal title="Cancel pharmacy charge?" onClose={() => setCancelLine(null)} labelledBy="cancel-pharmacy-title"
          actions={<><Button variant="ghost" onClick={() => setCancelLine(null)}>Keep charge</Button><Button variant="primary" disabled={busy} onClick={() => updateCharge(cancelLine, true)}>Cancel charge</Button></>}>
          This removes the undispensed medicine from the bill. Refer the patient to the cashier for any credit or refund.
        </Modal>
      )}
      {suggest && (
        <Modal title={`Alternatives for ${suggest.drugName}`} onClose={() => setSuggest(null)} labelledBy="alt-title" actions={<Button variant="ghost" onClick={() => setSuggest(null)}>Close</Button>}>
          {alternatives(suggest).length === 0 ? (
            <div className="text-muted">{flagsByLine[suggest.id]?.some((flag) => flag.kind === 'allergy') ? 'No alternative suggested for this allergy warning. Contact the prescriber for review.' : 'No matching drug is in stock.'}</div>
          ) : (
            alternatives(suggest).map((p) => (
              <button key={p.id} type="button" className="result-row" onClick={() => { setAlt({ ...alt, [suggest.id]: p.id }); setSuggest(null) }}>
                <span className="grow"><span className="r-title">{p.name}</span><span className="r-sub">{sums.get(p.id).sellable} in stock · {naira(p.price)}</span></span>
                <Pill tone="info" dot={false}>Use this</Pill>
              </button>
            ))
          )}
        </Modal>
      )}

      {untracked && (
        <Modal
          title={`Dispense ${untracked.line.drugName} without a stock record?`}
          onClose={() => setUntracked(null)}
          labelledBy="untracked-title"
          actions={<><Button variant="ghost" onClick={() => setUntracked(null)}>Cancel</Button><Button variant="primary" disabled={busy} onClick={runUntracked}>Dispense</Button></>}
        >
          <p className="mb-2">The drug is logged as dispensed, billed to the visit, and marked stock not recorded so it can be reviewed later.</p>
          <div className="text-muted mb-2">Quantity: {untracked.line.qty - (untracked.line.dispensedQty || 0)}</div>
          <div className="field">
            <label htmlFor="ut-price">Price for each (naira)</label>
            <Input id="ut-price" inputMode="decimal" value={untracked.price} onChange={(e) => setUntracked({ ...untracked, price: e.target.value })} />
          </div>
        </Modal>
      )}

      {approval && (
        <ApprovalModal
          title="Pharmacist approval needed"
          items={approval.items}
          onApproved={(r) => { approval.resolve(r); setApproval(null) }}
          onCancel={() => { approval.resolve(null); setApproval(null) }}
        />
      )}

      {outOfStock && (
        <Modal title={`Mark ${outOfStock.line.drugName} as out of stock?`} onClose={() => !busy && setOutOfStock(null)} labelledBy="oos-title"
          actions={<><Button variant="ghost" disabled={busy} onClick={() => setOutOfStock(null)}>Cancel</Button><Button variant="primary" disabled={busy || outOfStock.reason.trim().length < 3} onClick={markOutOfStock}>Mark out of stock</Button></>}>
          <p className="text-muted">The line closes as not supplied, so the patient can buy it elsewhere. This is recorded in the audit trail.</p>
          <Field label="Reason" htmlFor="oos-reason" required>
            <Input id="oos-reason" value={outOfStock.reason} onChange={(e) => setOutOfStock({ ...outOfStock, reason: e.target.value })} />
          </Field>
        </Modal>
      )}

      {labels && <LabelSheet records={labels} hospital={hospital} onClose={() => setLabels(null)} />}
    </>
  )
}
