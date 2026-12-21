export const TIERS = [
  { key: 'freemium', name: 'Freemium', min: 0, max: 300, fee: 0 },
  { key: 'small', name: 'Small', min: 301, max: 2000, fee: 25000 },
  { key: 'medium', name: 'Medium', min: 2001, max: 10000, fee: 150000 },
  { key: 'large', name: 'Large', min: 10001, max: Infinity, fee: 600000 },
]

export function tierFor(usageDays) {
  return TIERS.find((t) => usageDays >= t.min && usageDays <= t.max) || TIERS[0]
}

export function nextTier(tier) {
  const i = TIERS.findIndex((t) => t.key === tier.key)
  return TIERS[i + 1] || null
}

export function defaultHospitalConfig() {
  return {
    admission: { fee: 5000, bedPerDay: 8000 },
    expiryWindows: [30, 60, 90, 180, 365],
    notifyLowStock: false,
    pharmacyCollectPayments: true,
    paymentMethods: { cash: true, pos: true, transfer: true, hmo: true },
    receipt: { footer: 'Thank you', showAddress: true, showPhone: true },
    offline: { syncIntervalSec: 15 },
    departments: [
      { id: 'dept_gop', name: 'General outpatient', fee: 3000 },
      { id: 'dept_paed', name: 'Paediatrics', fee: 4000 },
      { id: 'dept_ante', name: 'Antenatal', fee: 5000 },
      { id: 'dept_emerg', name: 'Emergency', fee: 6000 },
    ],
    levy: { enabled: true, name: 'Hospital levy', amount: 500, showOnBill: true, appliesTo: 'both' },
    vat: { enabled: true, rate: 7.5, mode: 'exclusive' },
  }
}

export function routingDepartments(config) {
  const configured = Array.isArray(config?.departments) ? config.departments : []
  const names = new Set(configured.map((department) => String(department.name || '').trim().toLowerCase()))
  const extra = [
    { id: 'builtin_lab_route', name: 'Laboratory', fee: 0 },
    { id: 'builtin_pharmacy_route', name: 'Pharmacy', fee: 0 },
  ].filter((department) => !names.has(department.name.toLowerCase()) && config?.directWalkIns !== false)
  return [...configured, ...extra]
}

// Reception can send a walk-in straight to the lab or pharmacy, without a
// doctor, when the admin allows it (Settings → Hospital). Returns 'lab',
// 'pharmacy' or null for an ordinary clinic department.
export function walkInService(department, config) {
  if (!department || config?.directWalkIns === false) return null
  const name = String(department.name || '').trim().toLowerCase()
  if (department.id === 'builtin_lab_route' || name === 'laboratory' || name === 'lab') return 'lab'
  if (department.id === 'builtin_pharmacy_route' || name === 'pharmacy') return 'pharmacy'
  return null
}

export function hospitalConfig(hospital, remoteSettings = null) {
  const base = defaultHospitalConfig()
  const source = { ...(hospital || {}), ...(remoteSettings || {}) }
  return {
    doctorPolicy:source.doctorPolicy??{levels:{},senior:[]},
    waiverLimit:source.waiverLimit??0,
    departments: source.departments?.length ? source.departments : base.departments,
    admission: { ...base.admission, ...(source.admission || {}) },
    expiryWindows: source.expiryWindows?.length ? source.expiryWindows : base.expiryWindows,
    notifyLowStock: source.notifyLowStock ?? base.notifyLowStock,
    laboratoryPrepay: source.laboratoryPrepay ?? false,
    imagingPrepay: source.imagingPrepay ?? false,
    pharmacyCollectPayments: source.pharmacyCollectPayments ?? base.pharmacyCollectPayments,
    doctorTeamLink: source.doctorTeamLink || '',
    wards: Array.isArray(source.wards) ? source.wards : [],
    wardCover: source.wardCover === 'no_rn' ? 'no_rn' : 'rn_only',
    labourChart: source.labourChart === 'lcg' ? 'lcg' : 'who',
    directWalkIns: source.directWalkIns ?? true,
    // Tribe and religion are sensitive personal data (NDPA 2023). Off unless the hospital needs them.
    sensitiveDemographics: source.sensitiveDemographics ?? false,
    paymentMethods: { ...base.paymentMethods, ...(source.paymentMethods || {}) },
    receipt: { ...base.receipt, ...(source.receipt || {}) },
    offline: { ...base.offline, ...(source.offline || {}) },
    levy: { ...base.levy, ...(source.levy || {}) },
    vat: { ...base.vat, ...(source.vat || {}) },
  }
}

export const QUEUE_STATUSES = [
  { key: 'waiting', label: 'Waiting', tone: 'pending', row: 'warn' },
  { key: 'with_doctor', label: 'With doctor', tone: 'active', row: 'ok' },
  { key: 'at_pharmacy', label: 'At pharmacy', tone: 'info', row: 'info' },
  { key: 'at_cashier', label: 'At cashier', tone: 'pending', row: 'warn' },
  { key: 'pending_discharge', label: 'Pending discharge', tone: 'inactive', row: null },
]

export const STATUS_BY_KEY = Object.fromEntries(QUEUE_STATUSES.map((s) => [s.key, s]))

export const CLOSE_REASONS = [
  { key: 'discharged', label: 'Discharged' },
  { key: 'left', label: 'Left without completing' },
  { key: 'referred', label: 'Referred elsewhere' },
]
