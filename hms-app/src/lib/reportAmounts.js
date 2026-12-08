export const toKobo = (amount) => Math.round((Number(amount) || 0) * 100)

const add = (totals, key, amount) => totals.set(key, (totals.get(key) || 0) + amount)

export function summarizePatientBilling(visits, payments, since) {
  const methods = new Map()
  for (const payment of payments) {
    if (payment.syncConflict || payment.type === 'pending' || !(Date.parse(payment.createdAt) >= since)) continue
    for (const method of payment.methods || []) {
      add(methods, method.method, toKobo(method.amount) * (payment.type === 'refund' ? -1 : 1))
    }
  }

  const departments = new Map()
  const services = new Map()
  const doctors = new Map()
  for (const visit of visits) {
    for (const charge of visit.charges || []) {
      if (!(Date.parse(charge.at || visit.openedAt) >= since)) continue
      const amount = toKobo((Number(charge.unitPrice) || 0) * (Number(charge.qty) || 1))
      const consultation = charge.type === 'consultation' || charge.source === 'visit-routing-adjustment'
      add(departments, charge.department || visit.route?.department || 'Unassigned department', amount)
      add(services, consultation ? 'consultation' : charge.type || 'Unclassified charge', amount)
      if (!consultation) continue
      const id = charge.doctorId || charge.doctorName || 'unattributed'
      const doctor = doctors.get(id) || { id, name: charge.doctorName || 'Unattributed', fees: 0, visits: new Set() }
      doctor.fees += amount
      doctor.visits.add(visit.id)
      doctors.set(id, doctor)
    }
  }

  return {
    methods: [...methods],
    departments: [...departments],
    services: [...services],
    doctors: [...doctors.values()].sort((a, b) => b.fees - a.fees),
    netPatientPayments: [...methods].reduce((sum, [method, amount]) => method === 'hmo' ? sum : sum + amount, 0),
    hmo: methods.get('hmo') || 0,
  }
}
