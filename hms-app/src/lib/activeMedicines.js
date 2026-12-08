// The patient's other active medicines, for interaction and duplicate checks:
// pending or recent prescriptions, active ward medication orders and recorded home medicines.
const ACTIVE_DAYS = 30
const day = 86400000

const shortDate = (iso) => new Date(iso).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', timeZone: 'Africa/Lagos' })

export function genericFor(name, products, productId) {
  const product = (productId && (products || []).find((item) => item.id === productId)) ||
    (products || []).find((item) => item.name && item.name.toLowerCase() === String(name || '').toLowerCase())
  return product?.genericName || product?.name || name
}

function wardMedicines(visit) {
  const events = visit.demoWardEvents || visit.wardEvents || []
  const states = new Map()
  for (const event of events) if (event.kind === 'order-state') states.set(event.orderId, event.state)
  return [
    ...events.filter((event) => event.kind === 'order' && states.get(event.id) !== 'stopped')
      .map((event) => ({ name: event.medicine, source: 'ward medication order' })),
    ...events.filter((event) => event.kind === 'reconciliation')
      .map((event) => ({ name: event.medicine, source: 'home medicine' })),
  ]
}

export function activeMedicines({ patientId, prescriptions, visits, products, excludePrescriptionId, now = Date.now() }) {
  // Live queries hand over null while loading.
  const fromPrescriptions = (prescriptions || [])
    .filter((rx) => rx.patientId === patientId && rx.id !== excludePrescriptionId && rx.status !== 'cancelled' &&
      (['pending', 'partial'].includes(rx.status) || now - Date.parse(rx.createdAt) <= ACTIVE_DAYS * day))
    .flatMap((rx) => (rx.lines || []).filter((line) => line?.drugName && line.status !== 'cancelled').map((line) => ({
      name: line.drugName,
      generic: genericFor(line.drugName, products, line.productId),
      source: `${['pending', 'partial'].includes(rx.status) ? 'pending' : 'dispensed'} prescription, ${shortDate(rx.createdAt)}`,
    })))
  const fromWard = (visits || [])
    .filter((visit) => visit.patientId === patientId && visit.status !== 'closed')
    .flatMap(wardMedicines)
    .map((item) => ({ ...item, generic: genericFor(item.name, products) }))
  return [...fromPrescriptions, ...fromWard]
}
