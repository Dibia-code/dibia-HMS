import { isUnsettledPayment } from './billing.js'
export const toKobo = (amount) => Math.round((Number(amount) || 0) * 100)

const add = (totals, key, amount) => totals.set(key, (totals.get(key) || 0) + amount)

export function summarizePatientBilling(visits, payments, since, { prescriptions = [], dispensings = [] } = {}) {
  const methods = new Map()
  for (const payment of payments) {
    if (isUnsettledPayment(payment) || !(Date.parse(payment.createdAt) >= since)) continue
    for (const method of payment.methods || []) {
      if(method.confirmed===false) continue
      add(methods, method.method, toKobo(method.amount) * (payment.type === 'refund' ? -1 : 1))
    }
  }

  const departments = new Map()
  const services = new Map()
  const doctors = new Map()
  const diagnosticServices = new Map()
  const prescriptionsById = new Map(prescriptions.map((rx) => [rx.id, rx]))
  const dispensingById = new Map(dispensings.map((entry) => [entry.id, entry]))
  for (const visit of visits) {
    for (const charge of visit.charges || []) {
      if (!(Date.parse(charge.at || visit.openedAt) >= since)) continue
      const amount = toKobo((Number(charge.unitPrice) || 0) * (Number(charge.qty) || 1))
      const consultation = charge.type === 'consultation' || charge.source === 'visit-routing-adjustment'
      add(departments, charge.department || visit.route?.department || 'Unassigned department', amount)
      add(services, consultation ? 'consultation' : charge.type || 'Unclassified charge', amount)
      const pharmacy = charge.type === 'pharmacy'
      const diagnostic = charge.type === 'diagnostics'
      if (diagnostic) add(diagnosticServices, charge.label, amount)
      if (!consultation && !pharmacy && (!diagnostic || !charge.doctorId)) continue
      const rx = pharmacy ? prescriptionsById.get(charge.prescriptionId || dispensingById.get(charge.dispensingId)?.prescriptionId) : null
      const linkedRx = rx?.visitId === visit.id ? rx : null
      const name = consultation || diagnostic ? charge.doctorName : linkedRx?.prescriber?.trim()
      const staffId = consultation || diagnostic ? charge.doctorId : linkedRx?.source === 'dibia' ? linkedRx.createdBy : null
      const external = linkedRx?.source === 'external'
      const id = staffId || (name ? `${external ? 'external' : 'name'}:${name.toLowerCase()}` : 'unattributed')
      const doctor = doctors.get(id) || { id, name: name ? `${name}${external ? ' (external)' : ''}` : 'Unattributed', fees: 0, prescriptions: 0, diagnostics: 0, visits: new Set() }
      if (consultation) doctor.fees += amount
      if (pharmacy) doctor.prescriptions += amount
      if (diagnostic) doctor.diagnostics += amount
      doctor.visits.add(visit.id)
      doctors.set(id, doctor)
    }
  }

  return {
    methods: [...methods],
    departments: [...departments],
    services: [...services],
    diagnosticServices: [...diagnosticServices],
    doctors: [...doctors.values()].sort((a, b) => (b.fees + b.prescriptions + b.diagnostics) - (a.fees + a.prescriptions + a.diagnostics)),
    netPatientPayments: [...methods].reduce((sum, [method, amount]) => ['cash','pos','transfer'].includes(method) ? sum + amount : sum, 0),
    hmo: methods.get('hmo') || 0,
  }
}
