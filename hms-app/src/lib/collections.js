import { isUnsettledPayment } from './billing.js'

export const watDate = at => new Date(at).toLocaleDateString('en-CA', { timeZone: 'Africa/Lagos' })

function sourceOf(payment) {
  if (payment.department) return payment.department
  const sources = new Set((payment.lines || []).map(line => line.department || ({
    consultation:'Consultation', pharmacy:'Pharmacy', diagnostics:'Diagnostics', bed:'Inpatient'
  })[line.type] || 'Central'))
  return sources.size === 1 ? [...sources][0] : 'Central'
}

export function receipts(payments = [], sales = [], refunds = []) {
  const rows = []
  const byId = new Map([...payments, ...sales].map(r => [r.id, r]))
  function add(record, method, value, department, originalId) {
    const at = record.createdAt || record.refundedAt
    const original = byId.get(originalId)
    const selfPaid = record.channel === 'patient_self_service'
    const debit = record.type === 'refund' || record.reversal || record.saleId
    if (!['cash', 'transfer', 'pos'].includes(method) || !Number.isFinite(Date.parse(at)) ||
        isUnsettledPayment(record) || !Number.isFinite(+value) || +value <= 0) return
    rows.push({
      at, date: watDate(at), department, method, branch: record.branchId || original?.branchId,
      selfPaid, providerReference: record.providerReference || original?.providerReference,
      cashier: selfPaid ? 'patient_self_service' : record.cashierId || record.cashierName,
      name: selfPaid ? 'Patient self-pay' : record.cashierName,
      amount: (debit ? -1 : 1) * Math.round(value * 100) / 100,
      receipt: record.saleId ? record.id : record.receiptNo || record.reference || record.id,
      action: record.reversal ? 'Reversal' : debit ? 'Refund' : 'Received',
      original: debit && (original?.receiptNo || original?.reference || record.refundOfNo || originalId || 'Missing reference'),
      reason: record.reason,
    })
  }
  for (const p of payments) {
    for (const m of p.methods || []) if (m.confirmed !== false) add(p, m.method, m.amount, sourceOf(byId.get(p.refundOf) || p), p.refundOf)
  }
  for (const s of sales) {
    if (['completed', 'refunded'].includes(s.status)) add(s, s.payment, s.total, 'Pharmacy')
  }
  for (const r of refunds) {
    const sale = byId.get(r.saleId)
    if (sale && !isUnsettledPayment(sale)) add(r, r.method || sale.payment, r.amount, 'Pharmacy', r.saleId)
  }
  return rows.sort((a,b) => Date.parse(b.at) - Date.parse(a.at))
}

export function collectionSummary(rows,{since=0,until=Infinity,...filters}={}) {
  const matches=rows.filter(r=>Date.parse(r.at)>=since && Date.parse(r.at)<until &&
    Object.entries(filters).every(([k,v])=>!v || (r[k] || 'Unknown')===v))
  let incoming=0, outgoing=0
  for(const row of matches) {
    const kobo=Math.round(row.amount*100)
    if(kobo>0)incoming+=kobo
    else outgoing-=kobo
  }
  return {matches,received:incoming/100,out:outgoing/100,net:(incoming-outgoing)/100}
}
