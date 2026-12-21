import { chargeTaxClass, vatBreakdown, TAX_CLASSES } from './tax.js'
import { naira } from './format.js'

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100
const DAY = 86_400_000

export function stayDays(admission, now = Date.now()) {
  if (!admission?.admittedAt) return 0
  const end = admission.dischargedAt ? new Date(admission.dischargedAt).getTime() : now
  return Math.max(1, Math.ceil((end - new Date(admission.admittedAt).getTime()) / DAY))
}

export function computeBill(visit, config) {
  const charges = visit?.charges || []
  const levy = config.levy
  const admitted = visit?.type === 'inpatient' && visit?.admission?.admittedAt
  const days = admitted ? stayDays(visit.admission) : 0
  const scope = levy.appliesTo || 'both'
  const inScope = scope === 'both' || (admitted ? scope === 'inpatient' : scope === 'outpatient')
  const applyLevy = levy.enabled && inScope && (levy.amount || 0) > 0 && (admitted || charges.some((c) => c.type === 'consultation'))
  const levyAmount = applyLevy ? Number(levy.amount) * (admitted ? days : 1) : 0
  const showLevy = applyLevy && (levy.showOnBill || admitted)

  let firstConsult = true
  const lines = charges.map((c) => {
    const qty = Number(c.qty) || 1
    let unit = Number(c.unitPrice) || 0
    if (c.type === 'consultation' && firstConsult && applyLevy && !showLevy) {
      unit += levyAmount
    }
    if (c.type === 'consultation') firstConsult = false
    return { id: c.id, type: c.type, label: c.label, qty, unitPrice: unit, amount: round2(qty * unit), taxClass: chargeTaxClass(c) }
  })
  if (admitted) {
    const adm = config.admission
    if (adm.fee > 0) lines.push({ id: 'admission-fee', type: 'bed', label: 'Admission fee', qty: 1, unitPrice: adm.fee, amount: adm.fee, taxClass: chargeTaxClass({ type: 'bed', taxClass: adm.taxClass }) })
    if (adm.bedPerDay > 0) lines.push({ id: 'bed-days', type: 'bed', label: `Bed, ${days} day${days === 1 ? '' : 's'}`, qty: days, unitPrice: adm.bedPerDay, amount: round2(days * adm.bedPerDay), taxClass: chargeTaxClass({ type: 'bed', taxClass: adm.taxClass }) })
  }
  if (showLevy) {
    const label = admitted ? `${levy.name || 'Levy'}, ${days} day${days === 1 ? '' : 's'}` : levy.name || 'Levy'
    lines.push({ id: 'levy', type: 'levy', label, qty: 1, unitPrice: levyAmount, amount: levyAmount, taxClass: chargeTaxClass({ type: 'levy', taxClass: levy.taxClass }) })
  }

  const subtotal = round2(lines.reduce((sum, l) => sum + l.amount, 0))
  // VAT applies to standard-rated lines only (see lib/tax.js, NTA 2025).
  const { byClass, vatRate, vatMode, vat } = vatBreakdown(lines, config.vat)
  const total = vatMode === 'inclusive' ? subtotal : round2(subtotal + vat)
  return { lines, subtotal, vatRate, vatMode, vat, total, byClass }
}

export const isPendingPayment = (payment) => payment.type === 'pending'
export const isUnsettledPayment = (payment) => isPendingPayment(payment) || payment.syncConflict === true ||
  ['pending','failed','void','cancelled'].includes(payment.status) ||
  (payment.channel === 'patient_self_service' && (payment.status !== 'completed' || !payment.providerReference || !payment.methods?.length || payment.methods.some(m => m.confirmed === false)))

export function settlement(visit, payments, config) {
  const bill = computeBill(visit, config)
  let collected = 0
  let hmo = 0
  let refunded = 0
  for (const p of payments) {
    if (isUnsettledPayment(p)) continue
    if (p.type === 'refund') {
      refunded += Number(p.amount) || 0
      continue
    }
    for (const m of p.methods || []) {
      if (m.method === 'hmo') hmo += Number(m.amount) || 0
      else collected += Number(m.amount) || 0
    }
  }
  const paid = round2(collected - refunded)
  const waived = Math.min(Math.max(0,bill.total-paid-hmo),Math.max(0,Number(visit.waiver?.amount)||0))
  const balance = round2(Math.max(0, bill.total - paid - hmo - waived))
  const credit = round2(Math.max(0, paid + hmo - bill.total))
  let status = 'unpaid'
  if (bill.total > 0 && balance === 0) status = 'settled'
  else if (paid + hmo + waived > 0) status = 'part'
  if (bill.total === 0) status = paid + hmo > 0 ? 'advance' : 'empty'
  return { ...bill, paid, hmo, waived, refunded, balance, credit, status }
}

export const BILL_STATUS = {
  unpaid: { label: 'Unpaid', tone: 'failed', row: 'crit' },
  part: { label: 'Part-paid', tone: 'pending', row: 'warn' },
  settled: { label: 'Settled', tone: 'active', row: 'ok' },
  empty: { label: 'No charges', tone: 'inactive', row: null },
  advance: { label: 'Paid in advance', tone: 'active', row: 'ok' },
}

export const METHOD_LABEL = {
  cash: 'Cash',
  pos: 'POS / card',
  transfer: 'Bank transfer',
  hmo: 'HMO / insurance',
}

export function vatLabel(st) {
  const on = st.byClass ? ` on ${naira(st.byClass.standard)} standard-rated` : ''
  return st.vatMode === 'inclusive' ? `Includes VAT (${st.vatRate}%${on})` : `VAT (${st.vatRate}%${on})`
}

// Rows for the per-class breakdown on bills and receipts; classes with no lines are left out.
export function taxClassRows(st) {
  return Object.entries(st?.byClass || {}).filter(([, amount]) => amount > 0)
    .map(([key, amount]) => ({ key, label: TAX_CLASSES[key].label, amount }))
}

export function cashReceipt(tendered,amount) {
  const given=Math.round(Number(tendered ?? amount)*100)
  const due=Math.round(Number(amount)*100)
  if(!Number.isSafeInteger(given) || !Number.isSafeInteger(due) || given<due || due<0) throw Error('Check cash tendered.')
  return {tendered:given/100,change:(given-due)/100}
}
