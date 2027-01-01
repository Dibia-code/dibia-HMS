import { settlement } from '../../../hms-app/src/lib/billing.js'
import { nextStep } from '../shared/care.js'

// Rehearsal-only compatibility with the legacy billing module.
const isPendingPayment = (payment) => payment.type === 'pending'
const isUnsettledPayment = (payment) => isPendingPayment(payment) || payment.syncConflict === true ||
  ['pending','failed','void','cancelled'].includes(payment.status) ||
  (payment.channel === 'patient_self_service' && (payment.status !== 'completed' || !payment.providerReference || !payment.methods?.length || payment.methods.some(m => m.confirmed === false)))

export function careSummary(hospitalId, patientId, visits, payments, config, scope = 'self') {
  const matches = (r) => r.hospitalId === hospitalId && r.patientId === patientId && !r.deleted
  const history = visits.filter(matches).sort((a, b) => Date.parse(b.openedAt) - Date.parse(a.openedAt))
  const current = history.find((v) => v.status !== 'closed' && !v.closedAt)
  if (scope === 'guardian') return { status: current?.status || null }
  if (scope !== 'self') throw Error('Unknown permission')
  const receipts = payments.filter(
    (p) => matches(p) && !isUnsettledPayment(p) && history.some((v) => v.id === p.visitId),
  )
  const balance =
    current?.status === 'at_cashier' && config
      ? settlement(
          current,
          receipts.filter((p) => p.visitId === current.id),
          config,
        ).balance
      : null
  return {
    step: nextStep(current, balance),
    balance,
    visits: history.map((v) => ({ date: v.openedAt, status: v.status })),
    receipts: receipts
      .filter((p) => p.type === 'payment')
      .map((p) => ({ number: p.receiptNo, amount: p.amount })),
  }
}
