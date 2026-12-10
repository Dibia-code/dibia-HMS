import { getDB } from './db'
import { TENANT_STORES } from './schema'
import { ROLE } from '@/auth/roles'
import { defaultHospitalConfig } from '@/lib/hospital'
import { hashPin } from '@/lib/pin'
import { withTaxClass } from '@/lib/tax'
import { LocalRepository } from './repository'
import { diagnosticServices } from '@/lib/diagnostics'


const iso = (d) => d.toISOString()
const daysFromNow = (n) => {
  const d = new Date()
  d.setDate(d.getDate() + n)
  return iso(d)
}
const hoursAgo = (n) => iso(new Date(Date.now() - n * 3_600_000))

export const HOSPITAL_ID = 'hosp_demo'
export const HOSPITAL_SLUG = 'demohospital'
const HOSP_BRANCH = 'br_demo_hosp'
const HOSP_BRANCH_OUTREACH = 'br_demo_hosp_outreach'
const DEMO_STAFF_IDS = new Set(['st_h_admin', 'st_h_recep', 'st_h_duty', 'st_h_cash', 'st_h_pharm', 'st_h_doctor', 'st_h_doctor_bassey', 'st_h_nurse', 'st_h_nurse_relief', 'st_h_chew', 'st_h_lab'])

// Remove only the known synthetic Demo Hospital tenant when switching a local
// browser from the demo repository to the real backend-backed workspace.
export async function clearHospitalDemoData() {
  const db = await getDB()
  const tenantRows = await Promise.all(TENANT_STORES.map(async (store) => [
    store,
    await db.getAllFromIndex(store, 'by_hospital', HOSPITAL_ID),
  ]))
  const roles = (await db.getAll('staff_roles')).filter((row) => DEMO_STAFF_IDS.has(row.staffId))
  const hospital = await db.get('hospitals', HOSPITAL_ID)
  const queue = (await db.getAll('outbox')).filter((row) => {
    const payload = row.payload || {}
    return payload.hospitalId === HOSPITAL_ID || payload.branchId === HOSP_BRANCH || row.recordId === HOSPITAL_ID || DEMO_STAFF_IDS.has(payload.staffId)
  })
  const tx = db.transaction([...TENANT_STORES, 'hospitals', 'staff_roles', 'outbox'], 'readwrite')
  for (const [store, rows] of tenantRows) {
    const target = tx.objectStore(store)
    for (const row of rows) await target.delete(row.id)
  }
  if (hospital) await tx.objectStore('hospitals').delete(HOSPITAL_ID)
  for (const row of roles) await tx.objectStore('staff_roles').delete(row.id)
  for (const row of queue) await tx.objectStore('outbox').delete(row.seq)
  await tx.done

  for (const key of ['dibia.snapshot.hosp_demo', 'dibia.syncCursor.hosp_demo']) localStorage.removeItem(key)
  for (const key of ['dibia.hospital', 'dibia.facility']) {
    try {
      const cached = JSON.parse(localStorage.getItem(key) || 'null')
      if (cached?.id === HOSPITAL_ID || cached?.slug === HOSPITAL_SLUG || cached?.name === 'Demo Hospital') localStorage.removeItem(key)
    } catch { localStorage.removeItem(key) }
  }
}

// Restore the showcase tenant to its known-good starting state. This is only
// used by the local/explicit demo runtime; backend-backed tenants never call it.
export async function resetHospitalDemoData() {
  await clearHospitalDemoData()
  await ensureHospitalSeed()
  await ensureHospitalDemoStaff()
  await ensureHospitalPharmacySeed()
  await ensureHospitalOperationsSeed()
  await new LocalRepository().ensureBatches()
}

function buildHospital() {
  const P = HOSPITAL_ID
  const B = HOSP_BRANCH
  const cfg = defaultHospitalConfig()

  const hospitals = [
    {
      id: P,
      slug: HOSPITAL_SLUG,
      name: 'Demo Hospital',
      plan: 'Freemium',
      subscriptionStatus: 'active',
      email: 'hello@demohospital.ng',
      phone: '+234 800 555 0100',
      address: '12 Hospital Road, Aba',
      createdAt: daysFromNow(-40),
      ...cfg,
      notifyLowStock: true,
      demoSeedVersion: 2,
    },
  ]
  const branches = [
    { id: B, hospitalId: P, name: 'Main Campus', address: '12 Hospital Road, Aba', isMain: true },
    { id: HOSP_BRANCH_OUTREACH, hospitalId: P, name: 'Umuahia Outreach', address: '4 Aba Road, Umuahia', isMain: false },
  ]

  const staff = [
    { id: 'st_h_admin', hospitalId: P, branchId: B, name: 'Ifeoma Nwachukwu', email: 'admin@demohospital.ng', phone: '+234 803 555 0101', active: true },
    { id: 'st_h_recep', hospitalId: P, branchId: B, name: 'Amaka Obi', email: 'reception@demohospital.ng', phone: '+234 803 555 0102', active: true },
    { id: 'st_h_cash', hospitalId: P, branchId: B, name: 'Bola Adeyemi', email: 'cashier@demohospital.ng', phone: '+234 803 555 0103', active: true },
    { id: 'st_h_pharm', hospitalId: P, branchId: B, name: 'Chuka Eze', email: 'pharmacy@demohospital.ng', phone: '+234 803 555 0104', active: true },
    { id: 'st_h_doctor', hospitalId: P, branchId: B, name: 'Dr. Okafor', email: 'doctor@demohospital.ng', phone: '+234 803 555 0105', profession: 'doctor', active: true },
    { id: 'st_h_doctor_bassey', hospitalId: P, branchId: B, name: 'Dr. Bassey', email: 'doctor.bassey@demohospital.ng', phone: '+234 803 555 0106', profession: 'doctor', active: true },
  ]
  const staff_roles = [
    ['st_h_admin', ROLE.FACILITY_ADMIN],
    ['st_h_recep', ROLE.RECEPTIONIST],
    ['st_h_cash', ROLE.CASHIER],
    ['st_h_pharm', ROLE.PHARMACIST],
    ['st_h_doctor', ROLE.DOCTOR],
    ['st_h_doctor_bassey', ROLE.DOCTOR],
  ].map(([staffId, role]) => ({ id: `${staffId}__${role}`, staffId, role }))

  const products = [
    { id: 'pd_h_para', hospitalId: P, branchId: B, name: 'Paracetamol 500mg', category: 'Analgesics', barcode: '6008800000011', batch: 'DH-PARA-01', expiry: daysFromNow(210), quantity: 400, reorderLevel: 100, costPrice: 40, price: 90, rx: false },
    { id: 'pd_h_amox', hospitalId: P, branchId: B, name: 'Amoxicillin 500mg', category: 'Antibiotics', barcode: '6008800000028', batch: 'DH-AMOX-02', expiry: daysFromNow(38), quantity: 26, reorderLevel: 60, costPrice: 120, price: 240, rx: true },
    { id: 'pd_h_artem', hospitalId: P, branchId: B, name: 'Artemether-Lumefantrine', category: 'Antimalarials', barcode: '6008800000035', batch: 'DH-AL-03', expiry: daysFromNow(300), quantity: 80, reorderLevel: 40, costPrice: 650, price: 1200, rx: true },
    { id: 'pd_h_ors', hospitalId: P, branchId: B, name: 'ORS Sachets', category: 'Rehydration', barcode: '6008800000042', batch: 'DH-ORS-04', expiry: daysFromNow(500), quantity: 12, reorderLevel: 50, costPrice: 30, price: 70, rx: false },
  ]

  const patients = [
    { id: 'pt_1', dibiaId: 'DBA-7K2M-Q9XA', fullName: 'Chinedu Okeke', dob: '1988-04-12', sex: 'male', phone: '0803 411 2200', address: '5 Ngwa Road, Aba', kinName: 'Ada Okeke', kinPhone: '0803 411 2201', createdAt: daysFromNow(-30) },
    { id: 'pt_2', dibiaId: 'DBA-3PZ8-N4RD', fullName: 'Ngozi Adeleke', dob: '1995-09-03', sex: 'female', phone: '0806 220 9911', address: '18 Faulks Road, Aba', kinName: 'Tunde Adeleke', kinPhone: '0806 220 9912', createdAt: daysFromNow(-12) },
    { id: 'pt_3', dibiaId: 'DBA-Y5T1-B7HC', fullName: 'Emeka Nnamdi', dob: '1972-01-22', sex: 'male', phone: '0902 118 4455', address: '', kinName: '', kinPhone: '', createdAt: daysFromNow(-5) },
    { id: 'pt_4', dibiaId: 'DBA-D8W2-F6JE', fullName: 'Blessing Uche', dob: '2016-06-30', sex: 'female', phone: '0813 660 3388', address: '2 Osusu Road, Aba', kinName: 'Mrs Uche', kinPhone: '0813 660 3388', createdAt: daysFromNow(-3) },
    { id: 'pt_5', dibiaId: 'DBA-H1V6-K0GS', fullName: 'Musa Ibrahim', dob: '1965-11-08', sex: 'male', phone: '0705 330 7712', address: '9 Market Road, Aba', kinName: 'Hauwa Ibrahim', kinPhone: '0705 330 7713', createdAt: daysFromNow(-1) },
    { id: 'pt_6', dibiaId: 'DBA-R4C9-M2ZT', fullName: 'Adaora Eze', dob: '1990-02-14', sex: 'female', phone: '0811 902 5566', address: '31 Ehere Road, Aba', kinName: 'Ike Eze', kinPhone: '0811 902 5567', createdAt: hoursAgo(1) },
  ].map((p) => ({ hospitalId: P, updatedAt: p.createdAt, ...p }))

  const cons = (id, dept, fee, h) => ({ id, type: 'consultation', label: `Consultation, ${dept}`, qty: 1, unitPrice: fee, at: hoursAgo(h) })
  const drug = (id, label, qty, unit, h) => ({ id, type: 'pharmacy', label, qty, unitPrice: unit, at: hoursAgo(h) })

  const visitBase = { hospitalId: P, branchId: B, type: 'outpatient', openedBy: 'st_h_recep' }
  const visits = [
    { ...visitBase, id: 'vi_1', visitNo: 'V-DEMO-0001', patientId: 'pt_1', patientName: 'Chinedu Okeke', dibiaId: 'DBA-7K2M-Q9XA', status: 'at_cashier', route: { departmentId: 'dept_gop', department: 'General outpatient', doctor: 'Dr. Okafor' }, hmo: null, charges: [cons('ch_1a', 'General outpatient', 3000, 3), drug('ch_1b', 'Artemether-Lumefantrine', 1, 1200, 1), drug('ch_1c', 'Paracetamol 500mg', 10, 90, 1)], openedAt: hoursAgo(3) },
    { ...visitBase, id: 'vi_2', visitNo: 'V-DEMO-0002', patientId: 'pt_2', patientName: 'Ngozi Adeleke', dibiaId: 'DBA-3PZ8-N4RD', status: 'at_pharmacy', route: { departmentId: 'dept_ante', department: 'Antenatal', doctor: 'Dr. Bassey' }, hmo: { scheme: 'Hygeia HMO', memberId: 'HYG-220981' }, charges: [cons('ch_2a', 'Antenatal', 5000, 2)], openedAt: hoursAgo(2) },
    { ...visitBase, id: 'vi_3', visitNo: 'V-DEMO-0003', patientId: 'pt_3', patientName: 'Emeka Nnamdi', dibiaId: 'DBA-Y5T1-B7HC', status: 'with_doctor', route: { departmentId: 'dept_gop', department: 'General outpatient', doctor: 'Dr. Okafor' }, hmo: null, charges: [cons('ch_3a', 'General outpatient', 3000, 1)], openedAt: hoursAgo(1) },
    { ...visitBase, id: 'vi_4', visitNo: 'V-DEMO-0004', patientId: 'pt_4', patientName: 'Blessing Uche', dibiaId: 'DBA-D8W2-F6JE', status: 'waiting', route: { departmentId: 'dept_paed', department: 'Paediatrics', doctor: '' }, hmo: null, charges: [cons('ch_4a', 'Paediatrics', 4000, 0.5)], openedAt: hoursAgo(0.5) },
    { ...visitBase, id: 'vi_5', visitNo: 'V-DEMO-0005', patientId: 'pt_5', patientName: 'Musa Ibrahim', dibiaId: 'DBA-H1V6-K0GS', status: 'waiting', route: { departmentId: 'dept_emerg', department: 'Emergency', doctor: '', emergency: true }, hmo: null, charges: [cons('ch_5a', 'Emergency', 6000, 0.3)], openedAt: hoursAgo(0.3) },
    { ...visitBase, id: 'vi_6', visitNo: 'V-DEMO-0006', patientId: 'pt_6', patientName: 'Adaora Eze', dibiaId: 'DBA-R4C9-M2ZT', status: 'waiting', route: { departmentId: null, department: '', doctor: '' }, hmo: null, charges: [], openedAt: hoursAgo(0.1) },
    { ...visitBase, id: 'vi_old', visitNo: 'V-DEMO-0000', patientId: 'pt_1', patientName: 'Chinedu Okeke', dibiaId: 'DBA-7K2M-Q9XA', status: 'closed', closedReason: 'discharged', route: { departmentId: 'dept_gop', department: 'General outpatient', doctor: 'Dr. Okafor' }, hmo: null, charges: [cons('ch_0a', 'General outpatient', 3000, 720)], openedAt: daysFromNow(-30) },
  ].map((v) => ({ createdAt: v.openedAt, updatedAt: v.openedAt, ...v }))

  const oldLines = [{ id: 'ch_0a', type: 'consultation', label: 'Consultation, General outpatient', qty: 1, unitPrice: 3500, amount: 3500 }]
  const payments = [
    { id: 'pay_old', receiptNo: 'RCP-DEMO01', type: 'payment', visitId: 'vi_old', visitNo: 'V-DEMO-0000', patientId: 'pt_1', patientName: 'Chinedu Okeke', dibiaId: 'DBA-7K2M-Q9XA', hospitalId: P, branchId: B, methods: [{ method: 'cash', amount: 3500 }], amount: 3500, lines: oldLines, totals: { subtotal: 3500, vat: 0, total: 3500 }, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', note: '', createdAt: daysFromNow(-30), updatedAt: daysFromNow(-30) },
    { id: 'pay_2', receiptNo: 'RCP-DEMO02', type: 'payment', visitId: 'vi_2', visitNo: 'V-DEMO-0002', patientId: 'pt_2', patientName: 'Ngozi Adeleke', dibiaId: 'DBA-3PZ8-N4RD', hospitalId: P, branchId: B, methods: [{ method: 'pos', amount: 2000 }], amount: 2000, lines: [{ id: 'ch_2a', type: 'consultation', label: 'Consultation, Antenatal', qty: 1, unitPrice: 5000, amount: 5000 }], totals: { subtotal: 5500, vat: 0, total: 5500 }, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', note: '', createdAt: hoursAgo(1.5), updatedAt: hoursAgo(1.5) },
  ]

  const audit_log = [
    { id: 'au_h_1', hospitalId: P, action: 'patient.registered', ref: 'Adaora Eze Â· V-DEMO-0006', actorId: 'st_h_recep', at: hoursAgo(0.1) },
    { id: 'au_h_2', hospitalId: P, action: 'payment.recorded', ref: 'RCP-DEMO02 Â· Ngozi Adeleke', actorId: 'st_h_cash', amount: 2000, at: hoursAgo(1.5) },
  ]

  return { hospitals, branches, staff, staff_roles, products: products.map(withTaxClass), patients, visits, payments, audit_log }
}

export async function ensureHospitalSeed() {
  const db = await getDB()
  const existing = await db.get('hospitals', HOSPITAL_ID)
  if (existing) return false

  const data = buildHospital()
  const stores = Object.keys(data)
  const tx = db.transaction(stores, 'readwrite')
  for (const store of stores) {
    for (const row of data[store]) {
      await tx.objectStore(store).put(row)
    }
  }
  await tx.done
  return true
}

// Keep additive demo fixtures available for browsers that already have an
// older Demo Hospital database. This lets new demo accounts work without
// forcing reviewers to clear IndexedDB first.
export async function ensureHospitalDemoStaff() {
  const db = await getDB()
  if (!(await db.get('hospitals', HOSPITAL_ID))) return false
  const accounts = [
    { staff: { id: 'st_h_nurse', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Nurse Amina Bello', email: 'nursing@demohospital.ng', active: true }, role: ROLE.NURSE },
    { staff: { id: 'st_h_nurse_relief', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Nurse Ifeoma Eze', email: 'relief@demohospital.ng', active: true }, role: ROLE.NURSE },
    // Community health extension worker: a nurse account with no verified RN licence, so the ward
    // chart treats her as nursing support (covers only under a named supervisor).
    { staff: { id: 'st_h_chew', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Chinyere Okonkwo (CHEW)', email: 'chew@demohospital.ng', active: true }, role: ROLE.NURSE },
    { staff: { id: 'st_h_lab', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Tari Adebayo', email: 'lab@demohospital.ng', active: true }, role: ROLE.LABORATORY_TECHNICIAN },
    { staff: { id: 'st_h_admin', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Ifeoma Nwachukwu', email: 'admin@demohospital.ng', phone: '+234 803 555 0101', active: true }, role: ROLE.FACILITY_ADMIN },
    { staff: { id: 'st_h_recep', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Amaka Obi', email: 'reception@demohospital.ng', phone: '+234 803 555 0102', active: true }, role: ROLE.RECEPTIONIST },
    { staff: { id: 'st_h_duty', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Tunde Adeyemi', email: 'dutydesk@demohospital.ng', active: true, permGrants: ['ward.support'] }, role: ROLE.RECEPTIONIST },
    { staff: { id: 'st_h_cash', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Bola Adeyemi', email: 'cashier@demohospital.ng', phone: '+234 803 555 0103', active: true }, role: ROLE.CASHIER },
    { staff: { id: 'st_h_pharm', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Chuka Eze', email: 'pharmacy@demohospital.ng', phone: '+234 803 555 0104', active: true }, role: ROLE.PHARMACIST },
    // The demo pharmacist is also the superintendent pharmacist, so the PIN (1234) can approve
    // overrides. A plain pharmacist role cannot approve its own overrides.
    { staff: { id: 'st_h_pharm', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Chuka Eze', email: 'pharmacy@demohospital.ng', phone: '+234 803 555 0104', active: true }, role: ROLE.SUPERINTENDENT_PHARMACIST },
    { staff: { id: 'st_h_doctor', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Dr. Okafor', email: 'doctor@demohospital.ng', phone: '+234 803 555 0105', profession: 'doctor', active: true }, role: ROLE.DOCTOR },
    { staff: { id: 'st_h_doctor_bassey', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Dr. Bassey', email: 'doctor.bassey@demohospital.ng', phone: '+234 803 555 0106', profession: 'doctor', active: true }, role: ROLE.DOCTOR },
  ]
  const missingStaff = []
  const missingRoles = []
  for (const account of accounts) {
    if (!(await db.get('staff', account.staff.id))) missingStaff.push(account.staff)
    const roleId = `${account.staff.id}__${account.role}`
    if (!(await db.get('staff_roles', roleId))) missingRoles.push({ id: roleId, staffId: account.staff.id, role: account.role })
  }
  if (!missingStaff.length && !missingRoles.length) return false
  const tx = db.transaction(['staff', 'staff_roles'], 'readwrite')
  for (const staff of missingStaff) await tx.objectStore('staff').put(staff)
  for (const role of missingRoles) await tx.objectStore('staff_roles').put(role)
  await tx.done
  return true
}

// Pharmacy demo data for the hospital tenant: multi-batch stock, a controlled
// drug, an expired-only drug, prescriptions that trigger allergy, interaction
// and controlled-drug prompts. Additive, so databases seeded earlier get it too.
export async function ensureHospitalPharmacySeed() {
  const db = await getDB()
  if (!(await db.get('hospitals', HOSPITAL_ID))) return false
  if (await db.get('products', 'pd_h_warf')) return false

  const P = HOSPITAL_ID
  const B = HOSP_BRANCH
  const day = 86_400_000
  const inDays = (n) => new Date(Date.now() + n * day).toISOString().slice(0, 10)
  const now = iso(new Date())

  const drug = (id, name, generic, category, price, extra = {}) => ({
    id, hospitalId: P, branchId: B, name, genericName: generic, category, unit: 'tablet', packSize: 10, cartonSize: 10,
    price, costPrice: Math.round(price * 0.5), rx: true, controlled: false, thresholdOverride: null, createdAt: now, updatedAt: now, ...extra,
  })
  const products = [
    drug('pd_h_para', 'Paracetamol 500mg', 'paracetamol', 'Analgesics', 90, { rx: false, barcode: '6008800000011' }),
    drug('pd_h_amox', 'Amoxicillin 500mg', 'amoxicillin', 'Antibiotics', 240, { unit: 'capsule', barcode: '6008800000028' }),
    drug('pd_h_artem', 'Artemether-Lumefantrine', 'artemether-lumefantrine', 'Antimalarials', 1200, { barcode: '6008800000035' }),
    drug('pd_h_ors', 'ORS Sachets', 'oral rehydration salts', 'Rehydration', 70, { unit: 'sachet', rx: false, barcode: '6008800000042' }),
    drug('pd_h_tram', 'Tramadol 50mg', 'tramadol', 'Analgesics', 300, { unit: 'capsule', controlled: true }),
    drug('pd_h_warf', 'Warfarin 5mg', 'warfarin', 'Anticoagulants', 250),
    drug('pd_h_diclo', 'Diclofenac 50mg', 'diclofenac', 'Analgesics', 120, { rx: false }),
    drug('pd_h_flag', 'Amoxil Brand 500mg', 'amoxicillin', 'Antibiotics', 520, { unit: 'capsule' }),
  ]
  const batch = (id, productId, batchNo, expiry, received, balance, extra = {}) => ({
    id, hospitalId: P, branchId: B, productId, batchNo, mfgDate: null, expiry, received, balance,
    cost: 0, price: 0, supplier: 'MedPlus Distributors', receivedBy: 'st_h_pharm', receivedByName: 'Chuka Eze',
    receivedAt: hoursAgo(24 * 20), createdAt: now, updatedAt: now, ...extra,
  })
  const price = new Map(products.map((p) => [p.id, p]))
  const batches = [
    batch('bt_para_a', 'pd_h_para', 'DH-PARA-00', inDays(45), 300, 120),
    batch('bt_para_b', 'pd_h_para', 'DH-PARA-01', inDays(210), 300, 280),
    batch('bt_amox_a', 'pd_h_amox', 'DH-AMOX-02', inDays(38), 100, 20),
    batch('bt_artem_a', 'pd_h_artem', 'DH-AL-03', inDays(300), 100, 80),
    batch('bt_ors_a', 'pd_h_ors', 'DH-ORS-04', inDays(-12), 60, 12),
    batch('bt_tram_a', 'pd_h_tram', 'DH-TRAM-05', inDays(400), 80, 60),
    batch('bt_warf_a', 'pd_h_warf', 'DH-WARF-06', inDays(500), 60, 40),
    batch('bt_diclo_a', 'pd_h_diclo', 'DH-DICLO-07', inDays(240), 120, 90),
    batch('bt_flag_a', 'pd_h_flag', 'DH-AMOXIL-08', inDays(320), 40, 30),
  ].map((b) => ({ ...b, price: price.get(b.productId).price, cost: price.get(b.productId).costPrice }))
  for (const p of products) {
    const list = batches.filter((b) => b.productId === p.id)
    p.quantity = list.reduce((sum, b) => sum + b.balance, 0)
    p.initialStock = list.reduce((sum, b) => sum + b.received, 0)
    p.reorderLevel = Math.ceil(p.initialStock * 0.25)
  }
  const movements = batches.map((b) => ({
    id: `mv_${b.id}`, hospitalId: P, branchId: B, productId: b.productId, productName: price.get(b.productId).name,
    batchId: b.id, batchNo: b.batchNo, type: 'receipt', qty: b.received, batchBefore: 0, batchAfter: b.received,
    stockBefore: 0, stockAfter: b.received, staffId: 'st_h_pharm', staffName: 'Chuka Eze', ref: 'From MedPlus Distributors', reason: '', at: b.receivedAt,
  }))

  const rxLine = (id, name, productId, dose, frequency, duration, qty) => ({ id, status: 'pending', dispensedQty: 0, drugName: name, productId, dose, frequency, duration, qty })
  const prescriptions = [
    { id: 'rx_1', hospitalId: P, branchId: B, visitId: 'vi_2', visitNo: 'V-DEMO-0002', patientId: 'pt_2', patientName: 'Ngozi Adeleke', dibiaId: 'DBA-3PZ8-N4RD', source: 'dibia', prescriber: 'Dr. Bassey', status: 'pending', createdAt: hoursAgo(1.2), updatedAt: hoursAgo(1.2),
      lines: [rxLine('rl_1a', 'Amoxicillin 500mg', 'pd_h_amox', '500mg', 'Three times daily', '7 days', 21), rxLine('rl_1b', 'Paracetamol 500mg', 'pd_h_para', '500mg', 'When needed for pain', '5 days', 10)] },
    { id: 'rx_2', hospitalId: P, branchId: B, visitId: 'vi_3', visitNo: 'V-DEMO-0003', patientId: 'pt_3', patientName: 'Emeka Nnamdi', dibiaId: 'DBA-Y5T1-B7HC', source: 'dibia', prescriber: 'Dr. Okafor', status: 'pending', createdAt: hoursAgo(0.4), updatedAt: hoursAgo(0.4),
      lines: [rxLine('rl_2a', 'Warfarin 5mg', 'pd_h_warf', '5mg', 'Once daily', '30 days', 30), rxLine('rl_2b', 'Diclofenac 50mg', 'pd_h_diclo', '50mg', 'Twice daily', '5 days', 10), rxLine('rl_2c', 'Tramadol 50mg', 'pd_h_tram', '50mg', 'Every 8 hours when needed', '3 days', 9), rxLine('rl_2d', 'ORS Sachets', 'pd_h_ors', '1 sachet', 'After each loose stool', '3 days', 6)] },
  ]
  const pinHash = await hashPin('1234', 'st_h_pharm')
  const tx = db.transaction(['products', 'batches', 'stock_movements', 'prescriptions', 'patients', 'staff', 'visits'], 'readwrite')
  for (const p of products) await tx.objectStore('products').put(withTaxClass(p))
  for (const b of batches) await tx.objectStore('batches').put(b)
  for (const m of movements) await tx.objectStore('stock_movements').put(m)
  for (const r of prescriptions) await tx.objectStore('prescriptions').put(r)
  const pt2 = await tx.objectStore('patients').get('pt_2')
  if (pt2) await tx.objectStore('patients').put({ ...pt2, allergies: 'Penicillin' })
  const pharm = await tx.objectStore('staff').get('st_h_pharm')
  if (pharm) await tx.objectStore('staff').put({ ...pharm, pinHash })
  await tx.done
  return true
}

// Additive cross-module fixtures for the product tour. These records reuse the
// same entities and shapes the live screens already read, so demo visitors can
// move through billing, POS, purchasing, branches, HMO, expenses, devices,
// stocktaking and management reports without manufacturing a second workflow.
export async function ensureHospitalOperationsSeed() {
  const db = await getDB()
  const hospital = await db.get('hospitals', HOSPITAL_ID)
  if (!hospital) return false

  const P = HOSPITAL_ID
  const B = HOSP_BRANCH
  const now = iso(new Date())
  const records = {
    branches: [
      { id: HOSP_BRANCH_OUTREACH, hospitalId: P, name: 'Umuahia Outreach', address: '4 Aba Road, Umuahia', isMain: false, createdAt: daysFromNow(-28), updatedAt: now },
    ],
    customers: [
      { id: 'cu_h_1', hospitalId: P, name: 'Ikechukwu Eze', firstName: 'Ikechukwu', surname: 'Eze', otherNames: '', phone: '0808 551 2200', email: 'ikechukwu@example.ng', creditLimit: 25000, balance: 6400, standing: 'watch', dueDate: daysFromNow(8) },
      { id: 'cu_h_2', hospitalId: P, name: 'Hauwa Ibrahim', firstName: 'Hauwa', surname: 'Ibrahim', otherNames: '', phone: '0705 330 7713', email: '', creditLimit: 15000, balance: 12500, standing: 'overdue', dueDate: daysFromNow(-6) },
    ],
    suppliers: [
      { id: 'su_h_1', hospitalId: P, name: 'MedPlus Distributors', phone: '0802 330 4422', email: 'orders@medplus.example.ng', contactName: 'Nneka Okoro', creditTerms: 'Net 30', balanceOwed: 48000 },
      { id: 'su_h_2', hospitalId: P, name: 'Healthlink Supplies', phone: '0814 772 1190', email: 'sales@healthlink.example.ng', contactName: 'Tomi Adeola', creditTerms: 'Cash on delivery', balanceOwed: 0 },
    ],
    purchase_orders: [
      { id: 'po_h_1', hospitalId: P, branchId: B, reference: 'PO-1001', supplierId: 'su_h_1', status: 'pending', total: 14400, items: [{ productId: 'pd_h_amox', qty: 60, cost: 240 }], createdAt: daysFromNow(-2), updatedAt: now },
      { id: 'po_h_2', hospitalId: P, branchId: B, reference: 'PO-1000', supplierId: 'su_h_2', status: 'received', total: 8400, items: [{ productId: 'pd_h_ors', qty: 120, cost: 70 }], createdAt: daysFromNow(-15), updatedAt: daysFromNow(-12) },
    ],
    sales: [
      { id: 'sale_h_1', hospitalId: P, branchId: B, reference: 'SALE-DEMO-001', items: [{ productId: 'pd_h_para', name: 'Paracetamol 500mg', qty: 2, price: 90, lineTotal: 180 }], subtotal: 180, total: 180, payment: 'cash', customerId: null, customerName: null, cashierId: 'st_h_pharm', cashierName: 'Chuka Eze', status: 'completed', createdAt: hoursAgo(2), updatedAt: hoursAgo(2) },
      { id: 'sale_h_2', hospitalId: P, branchId: B, reference: 'SALE-DEMO-002', items: [{ productId: 'pd_h_ors', name: 'ORS Sachets', qty: 3, price: 70, lineTotal: 210 }], subtotal: 210, total: 210, payment: 'credit', customerId: 'cu_h_1', customerName: 'Ikechukwu Eze', cashierId: 'st_h_pharm', cashierName: 'Chuka Eze', status: 'completed', createdAt: hoursAgo(5), updatedAt: hoursAgo(5) },
    ],
    expenses: [
      { id: 'ex_h_1', hospitalId: P, branchId: B, category: 'Rent & utilities', amount: 85000, note: 'Generator diesel and electricity', payee: 'Main Campus utilities', payeePhone: '', payeeEmail: '', paymentStatus: 'paid', createdAt: daysFromNow(-4), updatedAt: daysFromNow(-4) },
      { id: 'ex_h_2', hospitalId: P, branchId: B, category: 'Salaries', amount: 240000, note: 'Clinical support allowance', payee: 'Demo Hospital payroll', payeePhone: '', payeeEmail: '', paymentStatus: 'unpaid', createdAt: daysFromNow(-1), updatedAt: daysFromNow(-1) },
    ],
    stock_counts: [
      { id: 'sc_h_1', hospitalId: P, branchId: B, blind: false, status: 'approved', countedBy: 'st_h_pharm', countedByName: 'Chuka Eze', approvedBy: 'st_h_admin', approvedByName: 'Ifeoma Nwachukwu', discrepancies: 1, items: [{ productId: 'pd_h_para', name: 'Paracetamol 500mg', system: 400, counted: 396, variance: -4 }, { productId: 'pd_h_amox', name: 'Amoxicillin 500mg', system: 26, counted: 26, variance: 0 }], createdAt: daysFromNow(-3), updatedAt: daysFromNow(-2), approvedAt: daysFromNow(-2) },
    ],
    transfers: [
      { id: 'tr_h_1', hospitalId: P, productId: 'pd_h_para', productName: 'Paracetamol 500mg', qty: 80, fromBranchId: B, toBranchId: HOSP_BRANCH_OUTREACH, status: 'pending', createdAt: daysFromNow(-1), updatedAt: daysFromNow(-1) },
      { id: 'tr_h_2', hospitalId: P, productId: 'pd_h_ors', productName: 'ORS Sachets', qty: 40, fromBranchId: B, toBranchId: HOSP_BRANCH_OUTREACH, status: 'approved', createdAt: daysFromNow(-10), updatedAt: daysFromNow(-8) },
    ],
    shift_reports: [
      { id: 'sr_h_1', hospitalId: P, branchId: B, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', expectedCash: 20000, countedCash: 20000, variance: 0, note: 'Morning shift balanced', status: 'submitted', createdAt: daysFromNow(-1), updatedAt: daysFromNow(-1) },
    ],
    devices: [
      { id: 'dv_h_1', hospitalId: P, name: 'Reception tablet', token: 'demo-reception-token', status: 'approved', assignedStaffId: 'st_h_recep', createdBy: 'st_h_admin', createdAt: daysFromNow(-7), updatedAt: daysFromNow(-7) },
      { id: 'dv_h_2', hospitalId: P, name: 'Pharmacy laptop', token: 'demo-pharmacy-token', status: 'pending', assignedStaffId: 'st_h_pharm', createdBy: 'st_h_admin', createdAt: daysFromNow(-1), updatedAt: daysFromNow(-1) },
    ],
    payments: [
      { id: 'pay_hmo_1', receiptNo: 'RCP-DEMO03', type: 'payment', visitId: 'vi_2', visitNo: 'V-DEMO-0002', patientId: 'pt_2', patientName: 'Ngozi Adeleke', dibiaId: 'DBA-3PZ8-N4RD', hospitalId: P, branchId: B, methods: [{ method: 'hmo', amount: 4000 }], amount: 4000, lines: [{ id: 'ch_2a', type: 'consultation', label: 'Consultation, Antenatal', qty: 1, unitPrice: 5000, amount: 5000 }], totals: { subtotal: 5000, vat: 0, total: 5000 }, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', note: 'Hygeia member billing', createdAt: hoursAgo(2.2), updatedAt: hoursAgo(2.2) },
    ],
    hmo_claims: [
      { id: 'claim_h_1', hospitalId: P, scheme: 'Hygeia HMO', claimNo: 'CLM-DEMO-0001', items: [{ paymentId: 'pay_hmo_1', visitId: 'vi_2', visitNo: 'V-DEMO-0002', patientName: 'Ngozi Adeleke', amount: 4000 }], amount: 4000, paidAmount: 0, status: 'submitted', createdBy: 'st_h_admin', createdAt: daysFromNow(-1), updatedAt: daysFromNow(-1), submittedAt: daysFromNow(-1) },
    ],
    audit_log: [
      { id: 'au_h_3', hospitalId: P, branchId: B, action: 'sale.recorded', ref: 'SALE-DEMO-001 · Paracetamol 500mg', actorId: 'st_h_pharm', amount: 180, at: hoursAgo(2) },
      { id: 'au_h_4', hospitalId: P, branchId: B, action: 'stock_count.approved', ref: 'Main Campus · 1 variance', actorId: 'st_h_admin', at: daysFromNow(-2) },
    ],
  }

  const stores = Object.keys(records)
  const tx = db.transaction([...stores, 'hospitals'], 'readwrite')
  await tx.objectStore('hospitals').put({ ...hospital, notifyLowStock: true, demoSeedVersion: 2, updatedAt: now })
  for (const store of stores) {
    const target = tx.objectStore(store)
    for (const row of records[store]) {
      if (!(await target.get(row.id))) await target.put({ hospitalId: P, ...row, createdAt: row.createdAt || now, updatedAt: row.updatedAt || now })
    }
  }
  await tx.done
  return true
}

// Sample wards for Demo Hospital (Nursing -> Ward settings, and the ward/bed suggestions when
// admitting from Queue). Zainab Sule's seeded admission uses Medical Ward / Bed 04.
const beds = (prefix, count) => Array.from({ length: count }, (_, index) => `${prefix}${String(index + 1).padStart(2, '0')}`)
export const DEMO_WARDS = [
  { id: 'wd_demo_medical', name: 'Medical Ward', spaces: beds('Bed ', 12), leadId: 'st_h_nurse' },
  { id: 'wd_demo_surgical', name: 'Surgical Ward', spaces: beds('Bed ', 10), leadId: 'st_h_nurse_relief' },
  { id: 'wd_demo_maternity', name: 'Maternity Ward', spaces: [...beds('Bed ', 8), 'Labour Room 1', 'Labour Room 2'], leadId: 'st_h_nurse' },
  { id: 'wd_demo_children', name: "Children's Ward", spaces: beds('Cot ', 6), leadId: null },
  { id: 'wd_demo_private', name: 'Private Rooms', spaces: ['Room 1', 'Room 2', 'Room 3', 'Room 4'], leadId: null },
]

export async function ensureClinicalDemoSeed() {
  const db = await getDB()
  const tx = db.transaction(['visits', 'patients', 'hospitals'], 'readwrite')
  const hospitals = tx.objectStore('hospitals')
  const hospital = await hospitals.get(HOSPITAL_ID)
  // Seed once, and only into an empty ward list, so an admin's own edits are never overwritten.
  if (hospital && !hospital.demoWardsSeeded) {
    const wards = Array.isArray(hospital.wards) && hospital.wards.length ? hospital.wards : DEMO_WARDS
    await hospitals.put({ ...hospital, wards, demoWardsSeeded: true, updatedAt: new Date().toISOString() })
  }
  const patients = tx.objectStore('patients')
  const visits = tx.objectStore('visits')
  const now = new Date().toISOString()
  if (!await patients.get('pt_clinical_ward')) {
    await patients.add({ id: 'pt_clinical_ward', hospitalId: HOSPITAL_ID, dibiaId: 'DBA-DEMO-WARD',
      fullName: 'Zainab Sule', dob: '1978-05-21', allergies: 'No known allergies', createdAt: now, updatedAt: now })
  }
  if (!await visits.get('vi_clinical_ward')) {
    await visits.add({
      id: 'vi_clinical_ward', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, patientId: 'pt_clinical_ward',
      visitNo: 'V-DEMO-WARD', patientName: 'Zainab Sule', dibiaId: 'DBA-DEMO-WARD', status: 'with_doctor',
      type: 'inpatient', charges: [], route: { doctorId: 'st_h_doctor', doctor: 'Dr. Okafor' },
      admission: { ward: 'Medical Ward', bed: 'Bed 04', admittedAt: now },
      vitals: { at: now, bloodPressure: '118/76', pulse: '82', temperature: '36.8', oxygen: '98' },
      openedAt: now, createdAt: now, updatedAt: now,
    })
  }
  const visit = await visits.get('vi_3')
  if (visit?.hospitalId === HOSPITAL_ID && !visit.vitals) {
    await visits.put({ ...visit, vitals: { at: now, bloodPressure: '124/78', pulse: '76', temperature: '36.7', oxygen: '99' } })
  }
  await tx.done
}

// Sample laboratory work so the worklist is not empty on first visit: an
// outside patient with a released malaria film and a pending FBC, and an
// antenatal urinalysis waiting for results. Seeded once per browser.
export async function ensureDiagnosticsDemoSeed() {
  const service = (id) => diagnosticServices.find((s) => s.id === id)
  const db = await getDB()
  const tx = db.transaction(['hospitals', 'patients', 'visits', 'diagnostic_orders'], 'readwrite')
  const hospitals = tx.objectStore('hospitals')
  const hospital = await hospitals.get(HOSPITAL_ID)
  if (!hospital || hospital.demoLabSeeded) { await tx.done; return }
  const patients = tx.objectStore('patients')
  const visits = tx.objectStore('visits')
  const orders = tx.objectStore('diagnostic_orders')
  const lab = { by: 'st_h_lab', name: 'Tari Adebayo' }
  const admin = { by: 'st_h_admin', name: 'Hospital Admin' }
  const charge = (id, s, at, doctor = {}) => ({
    id, diagnosticOrderId: id, serviceId: s.id, type: 'diagnostics', label: s.name, department: s.area, source: 'diagnostics',
    qty: 1, unitPrice: s.priceKobo / 100, taxClass: 'zero_rated', doctorId: doctor.id || null, doctorName: doctor.name || null, at,
  })
  const order = (id, visit, s, extra) => ({
    id, hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, visitId: visit.id, patientId: visit.patientId,
    patientName: visit.patientName, dibiaId: visit.dibiaId, visitNo: visit.visitNo, admissionId: null, admittedAt: null,
    encounterId: null, service: s, location: 'Shared Diagnostics desk', releases: [], revision: 1, ...extra,
  })

  if (!await patients.get('pt_lab_walkin')) {
    await patients.add({ id: 'pt_lab_walkin', hospitalId: HOSPITAL_ID, dibiaId: 'DBA-LAB1-W8KQ', fullName: 'Chiamaka Obi',
      sex: 'female', dob: '1993-02-14', phone: '0809 552 7710', lightRecord: true, registeredAt: 'laboratory', createdAt: hoursAgo(1.5), updatedAt: hoursAgo(1.5) })
  }
  const mp = service('mp')
  const fbc = service('fbc')
  const urine = service('urine')
  const walkAt = hoursAgo(1.5)
  const walkIn = {
    id: 'vi_lab_walkin', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, patientId: 'pt_lab_walkin', patientName: 'Chiamaka Obi',
    dibiaId: 'DBA-LAB1-W8KQ', visitNo: 'V-DEMO-LAB1', status: 'at_cashier', type: 'outpatient', labOnly: true, source: 'external',
    route: { department: 'Laboratory' }, referrer: { clinician: 'Dr. A. Nwosu', facility: 'St. Luke Clinic, Aba', phone: '' },
    charges: [charge('lab_seed_mp', mp, walkAt), charge('lab_seed_fbc', fbc, walkAt)],
    openedBy: 'st_h_lab', openedAt: walkAt, createdAt: walkAt, updatedAt: walkAt,
  }
  if (!await visits.get(walkIn.id)) await visits.add(walkIn)
  const referred = {
    source: 'external', clinicianId: null, clinicianName: null, referrer: walkIn.referrer,
    question: 'Fever and headache for 3 days, body weakness. Referred for MP and FBC.', diagnosis: 'Malaria; rule out sepsis',
  }
  const mpReport = { values: {
    'Malaria parasite': { value: 'Seen', unit: '', range: 'Not seen', flag: 'Abnormal' },
    Species: { value: 'P. falciparum', unit: '', range: 'Not applicable', flag: 'Abnormal' },
    Density: { value: '++ (11–100 per 100 fields)', unit: '', range: 'Not applicable', flag: 'Abnormal' },
  }, comment: 'Asexual forms of P. falciparum seen on thick film.' }
  const signedAt = hoursAgo(0.7)
  if (!await orders.get('lab_seed_mp')) {
    await orders.add(order('lab_seed_mp', walkIn, mp, {
      ...referred, urgency: 'urgent', status: 'released', revision: 8, specimenId: 'a1c3e5f7-mp', accessionId: 'a1c3e5f7-mp',
      requestedSpecimen: 'Thick and thin blood film', requestDetails: { specimen: 'Thick and thin blood film', antimalarials: 'None' },
      report: mpReport, signature: { name: admin.name, by: admin.by, at: signedAt },
      releases: [{ report: mpReport, signature: { name: admin.name, by: admin.by, at: signedAt }, releasedAt: signedAt, releasedBy: admin.by }],
      createdAt: walkAt, updatedAt: signedAt,
      history: [{ action: 'ordered', ...lab, at: walkAt }, { action: 'collect', ...lab, at: hoursAgo(1.4) }, { action: 'receive', ...lab, at: hoursAgo(1.3) },
        { action: 'complete', ...lab, at: hoursAgo(1) }, { action: 'review', ...lab, at: hoursAgo(0.9) }, { action: 'sign', ...admin, at: signedAt }, { action: 'release', ...admin, at: signedAt }],
    }))
  }
  if (!await orders.get('lab_seed_fbc')) {
    await orders.add(order('lab_seed_fbc', walkIn, fbc, {
      ...referred, urgency: 'routine', status: 'ordered', requestedSpecimen: 'EDTA whole blood',
      requestDetails: { specimen: 'EDTA whole blood', transfusion: 'No' }, createdAt: walkAt, updatedAt: walkAt,
      history: [{ action: 'ordered', ...lab, at: walkAt }],
    }))
  }
  const anc = await visits.get('vi_2')
  if (anc && !await orders.get('lab_seed_urine')) {
    const at = hoursAgo(1.2)
    await visits.put({ ...anc, charges: [...(anc.charges || []), charge('lab_seed_urine', urine, at, { id: 'st_h_doctor_bassey', name: 'Dr. Bassey' })] })
    await orders.add(order('lab_seed_urine', anc, urine, {
      source: 'clinical', clinicianId: 'st_h_doctor_bassey', clinicianName: 'Dr. Bassey', referrer: null,
      question: '28 weeks pregnant, mild ankle swelling, BP 138/88. Check for proteinuria.', diagnosis: 'Rule out pre-eclampsia',
      urgency: 'routine', status: 'received', revision: 3, specimenId: 'b2d4f6a8-ua', accessionId: 'b2d4f6a8-ua',
      requestedSpecimen: 'Midstream, clean catch', requestDetails: { specimen: 'Midstream, clean catch' },
      createdAt: at, updatedAt: hoursAgo(0.8),
      history: [{ action: 'ordered', by: 'st_h_doctor_bassey', name: 'Dr. Bassey', at }, { action: 'collect', ...lab, at: hoursAgo(1) }, { action: 'receive', ...lab, at: hoursAgo(0.8) }],
    }))
  }
  await hospitals.put({ ...hospital, demoLabSeeded: true })
  await tx.done
}
