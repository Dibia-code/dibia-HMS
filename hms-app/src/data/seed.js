import { getDB } from './db'
import { TENANT_STORES } from './schema'
import { ROLE } from '@/auth/roles'
import { defaultHospitalConfig, hospitalConfig } from '@/lib/hospital'
import { hashPin } from '@/lib/pin'
import { withTaxClass } from '@/lib/tax'
import { LocalRepository } from './repository'
import { diagnosticServices } from '@/lib/diagnostics'
import { PRE_OP_CHECKS as PRE, WHO_CHECKS as WHO } from '@/lib/surgery'
import { computeBill } from '@/lib/billing'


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
const DEMO_STAFF_IDS = new Set(['st_h_gm','st_h_pos','st_h_aux','st_h_admin', 'st_h_recep', 'st_h_duty', 'st_h_cash', 'st_h_pharm', 'st_h_doctor', 'st_h_doctor_bassey', 'st_h_nurse', 'st_h_nurse_relief', 'st_h_chew', 'st_h_lab','st_h_mortuary'])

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
    { id: 'st_h_cash', hospitalId: P, branchId: B, name: 'Bola Adeyemi', profession:'Chief Cashier', permGrants:['collections.review'], email: 'cashier@demohospital.ng', phone: '+234 803 555 0103', active: true },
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
    { id: 'pt_4', dibiaId: 'DBA-D8W2-F6JE', fullName: 'Blessing Uche', dob: daysFromNow(-640).slice(0, 10), sex: 'female',
      growth: [[0, 3.2, 49.0, 33.8], [42, 4.9, 56.0, 37.6], [98, 6.3, 61.5, 40.0], [183, 7.4, 66.0, 42.2], [274, 8.3, 70.2, 43.5], [365, 8.9, 73.6, 44.6], [457, 9.0, 76.0, 45.2], [548, 9.0, 78.0, 45.6], [620, 8.9, 79.4, 45.9]]
        .map(([d, weightKg, lengthCm, headCm], i) => ({ id: `gr_demo_${i}`, at: daysFromNow(-640 + d).slice(0, 10), weightKg, lengthCm, headCm, position: 'lying', ...(d === 620 ? { muacCm: 12.1 } : {}), recordedBy: d < 400 ? 'Immunisation clinic' : 'Nurse Amina Bello' })), phone: '0813 660 3388', address: '2 Osusu Road, Aba', kinName: 'Mrs Uche', kinPhone: '0813 660 3388', createdAt: daysFromNow(-3) },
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
    { ...visitBase, id: 'vi_4', visitNo: 'V-DEMO-0004', patientId: 'pt_4', patientName: 'Blessing Uche', dibiaId: 'DBA-D8W2-F6JE', status: 'waiting', route: { departmentId: 'dept_paed', department: 'Paediatrics', doctor: 'Dr. Okafor' }, hmo: null, charges: [cons('ch_4a', 'Paediatrics', 4000, 0.5)], openedAt: hoursAgo(0.5) },
    { ...visitBase, id: 'vi_5', visitNo: 'V-DEMO-0005', patientId: 'pt_5', patientName: 'Musa Ibrahim', dibiaId: 'DBA-H1V6-K0GS', status: 'waiting', route: { departmentId: 'dept_emerg', department: 'Emergency', doctor: '', emergency: true }, hmo: null, charges: [cons('ch_5a', 'Emergency', 6000, 0.3)], openedAt: hoursAgo(0.3) },
    { ...visitBase, id: 'vi_6', visitNo: 'V-DEMO-0006', patientId: 'pt_6', patientName: 'Adaora Eze', dibiaId: 'DBA-R4C9-M2ZT', status: 'waiting', route: { departmentId: 'dept_gop', department: 'General outpatient', doctor: '' }, hmo: null, charges: [cons('ch_6a','General outpatient',3000,0.1)], openedAt: hoursAgo(0.1) },
    { ...visitBase, id: 'vi_old', visitNo: 'V-DEMO-0000', patientId: 'pt_1', patientName: 'Chinedu Okeke', dibiaId: 'DBA-7K2M-Q9XA', status: 'closed', closedReason: 'discharged', route: { departmentId: 'dept_gop', department: 'General outpatient', doctor: 'Dr. Okafor' }, hmo: null, charges: [cons('ch_0a', 'General outpatient', 3000, 720)], openedAt: daysFromNow(-30) },
  ].map((v) => ({ createdAt: v.openedAt, updatedAt: v.openedAt, ...v }))

  const oldLines = [{ id: 'ch_0a', type: 'consultation', label: 'Consultation, General outpatient', qty: 1, unitPrice: 3500, amount: 3500 }]
  const payments = [
    { id: 'pay_old', receiptNo: 'RCP-DEMO01', type: 'payment', visitId: 'vi_old', visitNo: 'V-DEMO-0000', patientId: 'pt_1', patientName: 'Chinedu Okeke', dibiaId: 'DBA-7K2M-Q9XA', hospitalId: P, branchId: B, methods: [{ method: 'cash', amount: 3500 }], amount: 3500, lines: oldLines, totals: { subtotal: 3500, vat: 0, total: 3500 }, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', note: '', createdAt: daysFromNow(-30), updatedAt: daysFromNow(-30) },
    { id: 'pay_2', receiptNo: 'RCP-DEMO02', type: 'payment', visitId: 'vi_2', visitNo: 'V-DEMO-0002', patientId: 'pt_2', patientName: 'Ngozi Adeleke', dibiaId: 'DBA-3PZ8-N4RD', hospitalId: P, branchId: B, methods: [{ method: 'pos', amount: 2000 }], amount: 2000, lines: [{ id: 'ch_2a', type: 'consultation', label: 'Consultation, Antenatal', qty: 1, unitPrice: 5000, amount: 5000 }], totals: { subtotal: 5500, vat: 0, total: 5500 }, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', note: '', createdAt: hoursAgo(1.5), updatedAt: hoursAgo(1.5) },
  ]

  const audit_log = [
    { id: 'au_h_1', hospitalId: P, action: 'patient.registered', ref: 'Adaora Eze · V-DEMO-0006', actorId: 'st_h_recep', at: hoursAgo(0.1) },
    { id: 'au_h_2', hospitalId: P, action: 'payment.recorded', ref: 'RCP-DEMO02 · Ngozi Adeleke', actorId: 'st_h_cash', amount: 2000, at: hoursAgo(1.5) },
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
    { staff: { id: 'st_h_chew', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Chinyere Okonkwo (CHEW)', permGrants:['ward.support'], email: 'chew@demohospital.ng', active: true }, role: ROLE.NURSE },
    { staff: { id: 'st_h_mortuary', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Ada Eze', email: 'mortuary@demohospital.ng', active: true }, role: ROLE.MORTUARY_ATTENDANT },
    { staff: { id: 'st_h_lab', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Tari Adebayo', email: 'lab@demohospital.ng', active: true }, role: ROLE.LABORATORY_TECHNICIAN },
    { staff: { id: 'st_h_admin', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Ifeoma Nwachukwu', email: 'admin@demohospital.ng', phone: '+234 803 555 0101', active: true }, role: ROLE.FACILITY_ADMIN },
    { staff: { id: 'st_h_recep', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Amaka Obi', email: 'reception@demohospital.ng', phone: '+234 803 555 0102', active: true }, role: ROLE.RECEPTIONIST },
    { staff: { id:'st_h_gm', hospitalId:HOSPITAL_ID, branchId:HOSP_BRANCH, name:'Nneka Obi', profession:'General Manager', email:'manager@demohospital.ng', active:true }, role:ROLE.GENERAL_MANAGER },
    { staff: { id:'st_h_aux', hospitalId:HOSPITAL_ID, branchId:HOSP_BRANCH, name:'Efe Lawal', profession:'Healthcare Assistant (Auxiliary)', email:'aux@demohospital.ng', active:true, permGrants:['ward.support'] }, role:ROLE.WARD_ASSISTANT },
    { staff: { id:'st_h_pos', hospitalId:HOSPITAL_ID, branchId:HOSP_BRANCH, name:'Ada Ojo', profession:'Pharmacy Cashier', email:'counter@demohospital.ng', active:true }, role:ROLE.PHARMACY_CASHIER },
    { staff: { id: 'st_h_duty', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Tunde Adeyemi', email: 'dutydesk@demohospital.ng', active: true, permGrants: ['ward.support','queue.view','admissions.record'] }, role: ROLE.WARD_ASSISTANT },
    { staff: { id: 'st_h_cash', hospitalId: HOSPITAL_ID, branchId: HOSP_BRANCH, name: 'Bola Adeyemi', profession:'Chief Cashier', permGrants:['collections.review'], email: 'cashier@demohospital.ng', phone: '+234 803 555 0103', active: true }, role: ROLE.CASHIER },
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
    if (account.role === ROLE.GENERAL_MANAGER && await db.get('staff', account.staff.id)) continue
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
    refunds: [
      {id:'refund_demo_1', branchId:B, saleId:'sale_pos_2', reference:'SALE-P02', amount:350, reason:'Duplicate sale', cashierId:'st_h_pos', cashierName:'Ada Ojo', createdAt:now},
    ],
    sales: [
      ...[1,2].map(n => ({id:'sale_pos_'+n, branchId:B, reference:'SALE-P0'+n, items:[{productId:'pd_h_ors',name:'ORS Sachets',qty:5,price:70,lineTotal:350}],total:350, subtotal:350, payment:n===1?'pos':'cash', cashierId:'st_h_pos',cashierName:'Ada Ojo',status:n===1?'completed':'refunded',createdAt:now})),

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
  { id: 'wd_demo_medical', name: 'Medical Ward', memberIds:['st_h_nurse_relief','st_h_aux','st_h_duty','st_h_chew'], spaces: beds('Bed ', 12), leadId: 'st_h_nurse' },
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

// Showcase data so no screen looks empty in a demo: two weeks of past visits and payments
// (dashboard charts, reports, bills), operations at every theatre stage, more ward patients
// with charts (vitals, notes, assessment, care plan, partograph) and released lab results.
// All names are fictional. Seeded once per browser (flag demoShowcaseSeeded).
export async function ensureShowcaseDemoSeed() {
  const db = await getDB()
  const stores = ['hospitals', 'patients', 'visits', 'payments', 'surgeries', 'diagnostic_orders', 'audit_log']
  const tx = db.transaction(stores, 'readwrite')
  const hospitals = tx.objectStore('hospitals')
  const hospital = await hospitals.get(HOSPITAL_ID)
  // Add a distinct fictional checkout without attributing existing staff receipts to patients.
  if (hospital && !(await tx.objectStore('payments').get('pay_self_demo'))) {
    const patient = await tx.objectStore('patients').get('pt_1')
    if (patient?.hospitalId === HOSPITAL_ID) {
      const createdAt = new Date().toISOString()
      const common = {hospitalId:HOSPITAL_ID,branchId:HOSP_BRANCH_OUTREACH,patientId:patient.id,
        patientName:patient.fullName,dibiaId:patient.dibiaId,visitNo:'V-SELF-DEMO',createdAt,updatedAt:createdAt}
      const visit = {...common,id:'visit_self_demo',status:'closed',closedReason:'discharged',type:'outpatient',
        openedAt:createdAt,charges:[{id:'c_self',type:'consultation',label:'Consultation',qty:1,unitPrice:5000,at:createdAt}]}
      const bill = computeBill(visit,hospitalConfig(hospital))
      await tx.objectStore('visits').add(visit)
      await tx.objectStore('payments').add({...common,id:'pay_self_demo',receiptNo:'RCP-SELF-DEMO',visitId:visit.id,
        type:'payment',channel:'patient_self_service',status:'completed',providerReference:'DEMO-PS-001',
        methods:[{method:'transfer',amount:bill.total,confirmed:true,confirmedAt:createdAt}],amount:bill.total,
        lines:bill.lines,totals:{subtotal:bill.subtotal,vat:bill.vat,total:bill.total}})
    }
  }
  if (!hospital || hospital.demoShowcaseSeeded) { await tx.done; return }
  const P = HOSPITAL_ID
  const B = HOSP_BRANCH
  const H = 3_600_000
  const now = Date.now()
  const at = (hoursBack) => new Date(now - hoursBack * H).toISOString()
  const put = async (store, row) => { if (!(await tx.objectStore(store).get(row.id))) await tx.objectStore(store).put(row) }
  // Small fixed pseudo-random sequence so every browser gets the same picture.
  let seed = 7
  const rand = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280 }
  const pick = (list) => list[Math.floor(rand() * list.length)]

  // ---- patients
  const person = (id, dibiaId, fullName, dob, sex, extra = {}) => ({ id, hospitalId: P, dibiaId, fullName, dob, sex, phone: `080${String(30000000 + Math.floor(rand() * 9000000))}`, address: pick(['Ngwa Road, Aba', 'Faulks Road, Aba', 'Aba Owerri Road, Aba', 'Port Harcourt Road, Aba', 'Umuola, Aba']), createdAt: at(24 * 20), updatedAt: at(24 * 20), ...extra })
  const people = [
    person('pt_sc_kelechi', 'DBA-SC01-KA7Q', 'Kelechi Amadi', '1983-03-17', 'male', { bloodGroup: 'O+', genotype: 'AA', allergies: 'No known allergies' }),
    person('pt_sc_funmi', 'DBA-SC02-FA3M', 'Funmilayo Adeyemi', '1996-08-02', 'female', { bloodGroup: 'A+', genotype: 'AS', allergies: 'No known allergies' }),
    person('pt_sc_garba', 'DBA-SC03-IG5T', 'Ibrahim Garba', '1958-12-01', 'male', { bloodGroup: 'B+', genotype: 'AA', allergies: 'Sulfonamides' }),
    person('pt_sc_grace', 'DBA-SC04-GO2P', 'Grace Okoro', '1985-05-09', 'female', { bloodGroup: 'O-', genotype: 'AA', allergies: 'No known allergies' }),
    person('pt_sc_samuel', 'DBA-SC05-SE8L', 'Samuel Etim', '1999-10-21', 'male', { bloodGroup: 'O+', genotype: 'AS', allergies: 'No known allergies' }),
    person('pt_sc_uche', 'DBA-SC06-UN4W', 'Uchenna Nwosu', '1961-07-14', 'male', { bloodGroup: 'A+', genotype: 'AA', allergies: 'No known allergies' }),
    person('pt_sc_halima', 'DBA-SC07-HY9D', 'Halima Yusuf', '2019-01-30', 'female', { bloodGroup: 'B+', genotype: 'AS', allergies: 'No known allergies', kinName: 'Aisha Yusuf' }),
    person('pt_sc_ngozi', 'DBA-SC08-NE6R', 'Ngozika Eze', '1979-04-11', 'female', { bloodGroup: 'AB+', genotype: 'AA', allergies: 'No known allergies' }),
  ]
  const crowd = ['Obinna Chukwu', 'Ada Nwankwo', 'Tunde Bakare', 'Chioma Nnaji', 'Emmanuel Udo', 'Patience Okon', 'Yakubu Sani', 'Ifeanyi Ude', 'Rita Onyema', 'Victor Ekpo', 'Joy Agu', 'Peter Obi-Nnadi']
    .map((name, i) => person(`pt_sc_c${i}`, `DBA-SC${String(10 + i)}-C${i}X`, name, `${1960 + i * 4}-0${(i % 9) + 1}-1${i % 9}`, i % 2 ? 'female' : 'male'))
  for (const p of [...people, ...crowd]) await put('patients', p)

  // ---- two weeks of past outpatient visits, each paid
  const depts = [['General outpatient', 3000, 'Dr. Okafor'], ['Antenatal', 5000, 'Dr. Bassey'], ['Paediatrics', 4000, 'Dr. Bassey'], ['Surgery clinic', 5000, 'Dr. Okafor']]
  const drugs = [['Artemether-Lumefantrine', 1200], ['Paracetamol 500mg', 90], ['Amoxicillin 500mg', 240], ['ORS Sachets', 70], ['Diclofenac 50mg', 120]]
  let n = 100
  const pastVisits = []
  for (let day = 13; day >= 1; day -= 1) {
    const count = 4 + Math.floor(rand() * 6) + (day % 7 === 1 ? 3 : 0)
    for (let k = 0; k < count; k += 1) {
      n += 1
      const p = pick([...crowd, ...people.slice(0, 6)])
      const [dept, fee, doctor] = pick(depts)
      const [drug, price] = pick(drugs)
      const qty = drug.startsWith('Para') ? 10 : drug.startsWith('ORS') ? 6 : 1
      const opened = at(day * 24 - 8 - rand() * 8)
      const charges = [
        { id: `ch_sc_${n}a`, type: 'consultation', label: `Consultation, ${dept}`, qty: 1, unitPrice: fee, at: opened },
        { id: `ch_sc_${n}b`, type: 'pharmacy', label: drug, qty, unitPrice: price, at: opened },
      ]
      const visit = { id: `vi_sc_${n}`, hospitalId: P, branchId: B, type: 'outpatient', openedBy: 'st_h_recep', visitNo: `V-DEMO-${String(n).padStart(4, '0')}`,
        patientId: p.id, patientName: p.fullName, dibiaId: p.dibiaId, status: 'closed', closedReason: 'discharged', route: { department: dept, doctor }, hmo: null,
        charges, openedAt: opened, createdAt: opened, updatedAt: opened }
      pastVisits.push(visit)
      // Pay the bill exactly as Cashier would see it (levy and VAT included), so it settles.
      const bill = computeBill(visit, hospitalConfig(hospital))
      const total = bill.total
      await put('visits', visit)
      const method = pick(['cash', 'cash', 'pos', 'transfer'])
      const paidAt = new Date(Date.parse(opened) + 2 * H).toISOString()
      await put('payments', { id: `pay_sc_${n}`, receiptNo: `RCP-SC${n}`, type: 'payment', visitId: visit.id, visitNo: visit.visitNo, patientId: p.id, patientName: p.fullName, dibiaId: p.dibiaId,
        hospitalId: P, branchId: B, methods: [{ method, amount: total, ...(method === 'transfer' ? { confirmed: true, confirmedAt: paidAt } : {}) }], amount: total,
        lines: bill.lines,
        totals: { subtotal: bill.subtotal, vat: bill.vat, total }, cashierId: 'st_h_cash', cashierName: 'Bola Adeyemi', note: '', createdAt: paidAt, updatedAt: paidAt })
    }
  }

  // ---- released lab results over the fortnight (turnaround chart, worklist history)
  const svc = (id) => diagnosticServices.find((s) => s.id === id)
  const lab = { by: 'st_h_lab', name: 'Tari Adebayo' }
  const reports = {
    mp: (pos) => ({ values: { 'Malaria parasite': { value: pos ? 'Seen' : 'Not seen', unit: '', range: 'Not seen', flag: pos ? 'Abnormal' : '' } }, comment: pos ? 'P. falciparum seen.' : 'No parasites seen.' }),
    cp_glucose_random: () => { const v = (4.2 + rand() * 4).toFixed(1); return { values: { 'Glucose (random)': { value: v, unit: 'mmol/L', range: '3.6–6.7', flag: Number(v) > 6.7 ? 'H' : '' } }, comment: '' } },
  }
  let li = 0
  for (const visit of pastVisits.filter((_, i) => i % 3 === 0)) {
    const id = pick(['mp', 'mp', 'cp_glucose_random'])
    const s = svc(id)
    if (!s) continue
    li += 1
    const ordered = Date.parse(visit.openedAt) + 0.3 * H
    const released = ordered + (35 + rand() * 120) * 60000
    const report = reports[id](rand() > 0.5)
    const sig = { name: 'Tari Adebayo', by: 'st_h_lab', at: new Date(released).toISOString() }
    const o = new Date(ordered).toISOString()
    await put('diagnostic_orders', { id: `lab_sc_${li}`, hospitalId: P, branchId: B, visitId: visit.id, patientId: visit.patientId, patientName: visit.patientName, dibiaId: visit.dibiaId,
      visitNo: visit.visitNo, admissionId: null, admittedAt: null, encounterId: null, service: s, location: 'Shared Diagnostics desk', source: 'clinical',
      clinicianId: 'st_h_doctor', clinicianName: visit.route.doctor, referrer: null, question: 'Fever, rule out malaria', diagnosis: 'Febrile illness', urgency: 'routine',
      status: 'released', revision: 8, specimenId: `sc-${li}`, accessionId: `sc-${li}`, report, signature: sig,
      releases: [{ report, signature: sig, releasedAt: sig.at, releasedBy: 'st_h_lab' }], createdAt: o, updatedAt: sig.at,
      history: [{ action: 'ordered', by: 'st_h_doctor', name: visit.route.doctor, at: o }, { action: 'collect', ...lab, at: o }, { action: 'complete', ...lab, at: sig.at }, { action: 'release', ...lab, at: sig.at }] })
  }

  // ---- current admissions with ward charts
  const ev = (id, kind, hoursBack, actor, body) => ({ id, kind, actorId: actor.id, author: actor.name, authorRole: actor.role, enteredAt: at(hoursBack), actualAt: at(hoursBack), ...body })
  const amina = { id: 'st_h_nurse', name: 'Nurse Amina Bello', role: 'Registered nurse' }
  const ifeoma = { id: 'st_h_nurse_relief', name: 'Nurse Ifeoma Eze', role: 'Registered nurse' }
  const duty = (id, ward, staff) => ({ id, kind: 'duty', ward, author: 'Ward lead roster', staffId: staff.id, start: at(3), enteredAt: at(3), end: at(-24 * 30) })
  const vit = (id, hoursBack, actor, v) => ev(id, 'observation', hoursBack, actor, { values: `Temp ${v.temperature} °C · Pulse ${v.pulse}/min · Resp ${v.respiratoryRate}/min · BP ${v.systolic}/${v.diastolic} mmHg · SpO₂ ${v.oxygen}%${v.pain != null ? ` · Pain ${v.pain}/10` : ''}`, vitals: v })
  const admit = (id, p, ward, bed, hoursBack, doctorId, doctor, events, extra = {}) => ({
    id, hospitalId: P, branchId: B, patientId: p.id, patientName: p.fullName, dibiaId: p.dibiaId, visitNo: `V-DEMO-${id.slice(-4).toUpperCase()}`,
    status: 'with_doctor', type: 'inpatient', charges: [],
    route: { doctorId, doctor }, admission: { ward, bed, admittedAt: at(hoursBack) }, openedAt: at(hoursBack), createdAt: at(hoursBack), updatedAt: at(1), demoWardEvents: events, ...extra,
  })
  const [kelechi, funmi, garba, grace, samuel, uche, halima, ngozi] = people

  const kelechiEvents = [
    duty('sc-duty-k', 'Surgical Ward', ifeoma),
    ev('sc-ass-k', 'assessment', 70, ifeoma, { sections: { arrival: 'Arrived from recovery by trolley, drowsy but rousable.', skin: 'Dressing over right iliac fossa dry and intact.', elimination: 'Passed urine 6 h post-op.', activity: 'Mobilising with help from day 1.', diagnoses: 'Acute pain related to surgical wound; risk of infection.' } }),
    ev('sc-cp-k', 'care-plan', 69, ifeoma, { diagnosis: 'Acute pain related to surgical incision', objectives: 'Pain score 3/10 or less within 48 hours', orders: 'Analgesia as charted; reposition 2-hourly; check wound each shift; encourage early walking.' }),
    // 4-hourly post-op observations: fever and tachycardia settling, pain coming down.
    ...[
      [66, 37.9, 104, 22, 128, 82, 96, 7, 1, 0], [62, 37.8, 100, 22, 126, 80, 96, 7, null, null], [58, 37.6, 98, 20, 124, 82, 97, 6, 1, null],
      [54, 37.7, 96, 20, 126, 80, 97, 6, null, null], [50, 37.6, 96, 20, 124, 80, 97, 5, 1, 0], [46, 37.4, 92, 20, 122, 78, 97, 5, null, null],
      [42, 37.5, 94, 18, 124, 80, 98, 5, 1, null], [38, 37.2, 90, 18, 122, 78, 98, 4, null, null], [34, 37.2, 88, 18, 122, 78, 98, 4, 2, 0],
      [30, 37.0, 86, 18, 120, 78, 98, 4, null, null], [26, 37.1, 86, 18, 120, 76, 98, 3, 1, null], [22, 36.9, 84, 18, 120, 76, 98, 3, null, null],
      [18, 36.9, 82, 18, 120, 76, 98, 3, 1, 1], [14, 36.8, 80, 16, 118, 76, 99, 3, null, null], [10, 36.9, 80, 16, 118, 74, 99, 2, 1, null],
      [6, 36.7, 78, 16, 118, 74, 99, 2, null, null], [2, 36.8, 78, 16, 118, 74, 99, 2, 1, 0],
    ].map(([h, temperature, pulse, respiratoryRate, systolic, diastolic, oxygen, pain, urine, stool], i) =>
      vit(`sc-v-k${i + 1}`, h, h > 30 && h < 50 ? amina : ifeoma, { temperature, pulse, respiratoryRate, systolic, diastolic, oxygen, pain,
        ...(urine != null ? { urine: urine * 250 + 50 } : {}), consciousness: 'A', ...(stool != null ? { stool } : {}), ...(h === 66 || h === 18 ? { weight: 74 } : {}) })),
    ev('sc-n-k1', 'nursing-note', 20, amina, { category: 'Wound or dressing', note: 'Wound inspected, clean and dry, no discharge. Dressing left intact.' }),
    ev('sc-n-k2', 'nursing-note', 2, ifeoma, { category: 'Patient condition', note: 'Tolerating soft diet, walked to the toilet unaided. Pain controlled with oral analgesia.' }),
  ]
  const funmiEvents = [
    duty('sc-duty-f', 'Maternity Ward', amina),
    ev('sc-ass-f', 'assessment', 7, amina, { sections: { arrival: 'Walked in with husband, contractions since early morning.', inspection: 'G2P1, term pregnancy, cephalic.', diagnoses: 'Labour in progress; anxiety about delivery.' } }),
    ev('sc-p-f1', 'partograph', 6, amina, { reading: { fhr: 140, cervix: 4, descent: 4, contractions: 2, contractionSeconds: 15, pulse: 84, systolic: 118, diastolic: 76, temperature: 36.8, liquor: 'I (intact)' }, start: { gravida: 2, para: 1, membranesRupturedAt: null } }),
    // Half-hourly fetal heart and contractions between the 2-hourly examinations, as on the paper partograph.
    ...[[5.5, 142, 2, 15, 84], [5, 138, 3, 18, 86], [4.5, 140, 3, 35, 86], [3.5, 134, 3, 40, 88], [3, 136, 3, 40, 88], [2.5, 130, 4, 40, 90],
      [1.5, 132, 4, 45, 90], [1, 126, 4, 45, 92]].map(([h, fhr, contractions, contractionSeconds, pulse], i) =>
      ev(`sc-p-fh${i}`, 'partograph', h, amina, { reading: { fhr, contractions, contractionSeconds, pulse, ...(h === 5 ? { urineVolume: 150, urineProtein: 'Nil', urineAcetone: 'Nil' } : {}), ...(h === 3 ? { temperature: 37 } : {}) } })),
    ev('sc-p-f2', 'partograph', 4, amina, { reading: { fhr: 136, cervix: 6, descent: 3, contractions: 3, contractionSeconds: 40, pulse: 88, liquor: 'C (clear)', moulding: '0' } }),
    ev('sc-p-f3', 'partograph', 2, amina, { reading: { fhr: 132, cervix: 7, descent: 3, contractions: 4, contractionSeconds: 45, pulse: 90, systolic: 122, diastolic: 80, liquor: 'C (clear)', moulding: '+', urineVolume: 100, urineProtein: 'Trace', urineAcetone: 'Nil', drugs: 'IV Ringer\'s lactate 1 L', oxytocin: 0 } }),
    ev('sc-p-f4', 'partograph', 0.5, amina, { reading: { fhr: 128, cervix: 8, descent: 2, contractions: 4, contractionSeconds: 50, pulse: 92 } }),
  ]
  const halimaEvents = [
    vit('sc-v-h1', 30, amina, { temperature: 39.4, pulse: 140, respiratoryRate: 34, systolic: 95, diastolic: 60, oxygen: 95 }),
    vit('sc-v-h2', 20, amina, { temperature: 38.6, pulse: 128, respiratoryRate: 30, systolic: 96, diastolic: 60, oxygen: 96 }),
    vit('sc-v-h3', 8, amina, { temperature: 37.5, pulse: 112, respiratoryRate: 26, systolic: 98, diastolic: 62, oxygen: 98 }),
    ev('sc-n-h1', 'nursing-note', 8, amina, { category: 'Family and communication', note: 'Mother updated on progress. Child taking oral fluids and playing.' }),
  ]
  const ngoziEvents = [
    duty('sc-duty-n', 'Medical Ward', amina),
    // Hypertensive emergency with drowsiness on admission: BP and GCS improve together.
    vit('sc-v-n1', 40, amina, { temperature: 36.9, pulse: 92, respiratoryRate: 20, systolic: 178, diastolic: 104, oxygen: 97, gcsEye: 3, gcsVerbal: 4, gcsMotor: 6, pupilLeft: 3, pupilRight: 3, pupilLeftReaction: 'brisk', pupilRightReaction: 'brisk' }),
    vit('sc-v-n1b', 36, amina, { temperature: 36.8, pulse: 90, respiratoryRate: 20, systolic: 170, diastolic: 100, oxygen: 97, gcsEye: 3, gcsVerbal: 4, gcsMotor: 6, pupilLeft: 3, pupilRight: 3, pupilLeftReaction: 'brisk', pupilRightReaction: 'brisk' }),
    vit('sc-v-n1c', 32, amina, { temperature: 36.8, pulse: 88, respiratoryRate: 18, systolic: 164, diastolic: 98, oxygen: 98, gcsEye: 4, gcsVerbal: 4, gcsMotor: 6, pupilLeft: 3, pupilRight: 3, pupilLeftReaction: 'brisk', pupilRightReaction: 'brisk' }),
    vit('sc-v-n1d', 28, amina, { temperature: 36.7, pulse: 88, respiratoryRate: 18, systolic: 160, diastolic: 98, oxygen: 98, gcsEye: 4, gcsVerbal: 5, gcsMotor: 6, pupilLeft: 3, pupilRight: 3, pupilLeftReaction: 'brisk', pupilRightReaction: 'brisk' }),
    vit('sc-v-n2', 24, amina, { temperature: 36.7, pulse: 86, respiratoryRate: 18, systolic: 156, diastolic: 96, oxygen: 98, gcsEye: 4, gcsVerbal: 5, gcsMotor: 6, pupilLeft: 3, pupilRight: 3, pupilLeftReaction: 'brisk', pupilRightReaction: 'brisk' }),
    vit('sc-v-n2b', 16, amina, { temperature: 36.8, pulse: 84, respiratoryRate: 18, systolic: 150, diastolic: 92, oxygen: 98, gcsEye: 4, gcsVerbal: 5, gcsMotor: 6 }),
    vit('sc-v-n2c', 10, amina, { temperature: 36.7, pulse: 82, respiratoryRate: 18, systolic: 146, diastolic: 90, oxygen: 98, gcsEye: 4, gcsVerbal: 5, gcsMotor: 6 }),
    vit('sc-v-n3', 6, amina, { temperature: 36.8, pulse: 80, respiratoryRate: 18, systolic: 142, diastolic: 88, oxygen: 98, gcsEye: 4, gcsVerbal: 5, gcsMotor: 6 }),
    ev('sc-cp-n', 'care-plan', 38, amina, { diagnosis: 'Risk of injury related to high blood pressure', objectives: 'BP below 150/90 within 72 hours', orders: 'BP 4-hourly; give antihypertensives as charted; low-salt diet; report headache or blurred vision.' }),
  ]
  for (const v of [
    admit('vi_sc_adm_kel1', kelechi, 'Surgical Ward', 'Bed 03', 72, 'st_h_doctor', 'Dr. Okafor', kelechiEvents),
    admit('vi_sc_adm_fun2', funmi, 'Maternity Ward', 'Labour Room 1', 8, 'st_h_doctor_bassey', 'Dr. Bassey', funmiEvents),
    admit('vi_sc_adm_hal3', halima, "Children's Ward", 'Cot 02', 32, 'st_h_doctor_bassey', 'Dr. Bassey', halimaEvents),
    admit('vi_sc_adm_ngo4', ngozi, 'Medical Ward', 'Bed 07', 42, 'st_h_doctor', 'Dr. Okafor', ngoziEvents),
    admit('vi_sc_adm_gar5', garba, 'Surgical Ward', 'Bed 06', 6, 'st_h_doctor', 'Dr. Okafor', [duty('sc-duty-g', 'Surgical Ward', ifeoma)]),
  ]) await put('visits', v)
  // Outpatient visits for the theatre cases that are not admitted yet.
  const opVisit = (id, p, hoursBack) => ({ id, hospitalId: P, branchId: B, type: 'outpatient', openedBy: 'st_h_recep', visitNo: `V-DEMO-${id.slice(-4).toUpperCase()}`, patientId: p.id, patientName: p.fullName, dibiaId: p.dibiaId,
    status: 'at_cashier', route: { department: 'Surgery clinic', doctor: 'Dr. Okafor' }, charges: [], openedAt: at(hoursBack), createdAt: at(hoursBack), updatedAt: at(hoursBack) })
  for (const v of [opVisit('vi_sc_op_gra6', grace, 20), opVisit('vi_sc_op_sam7', samuel, 3), opVisit('vi_sc_op_uch8', uche, 5)]) await put('visits', v)

  // ---- theatre: one case at every stage
  const allTrue = (items) => Object.fromEntries(items.map((i) => [i.id, true]))
  const okafor = 'Dr. Okafor'
  const stampAt = (hoursBack, by = 'Nurse Ifeoma Eze') => ({ by, at: at(hoursBack) })
  const surgery = (id, p, visitId, visitNo, status, procedure, extra) => ({
    id, hospitalId: P, branchId: B, patientId: p.id, patientName: p.fullName, dibiaId: p.dibiaId, sex: p.sex, allergies: p.allergies || '', visitId, visitNo, status,
    urgency: 'elective', procedure, side: '', theatre: 'Theatre 1', surgeonId: 'st_h_doctor', surgeonName: okafor, assistant: 'Dr. Bassey', anaesthetist: 'Dr. Ogbonna (anaesthetist)', anaesthesia: 'General',
    durationMin: 60, notes: '', preOp: {}, who: {}, milestones: {}, events: [], items: [], counts: {}, opNote: {}, recovery: { obs: [] },
    bookedBy: 'st_h_doctor', bookedByName: okafor, createdAt: at(80), updatedAt: at(1), ...extra,
  })
  const fullWho = { sign_in: allTrue(WHO.sign_in.items), time_out: allTrue(WHO.time_out.items), sign_out: allTrue(WHO.sign_out.items) }
  const ms = (startBack) => ({ in_theatre: stampAt(startBack), anaesthesia_start: stampAt(startBack - 0.1), incision: stampAt(startBack - 0.3), closure: stampAt(startBack - 1.1), anaesthesia_end: stampAt(startBack - 1.2), out_of_theatre: stampAt(startBack - 1.3) })
  const counts = { Swabs: { before: '20', after: '20' }, Instruments: { before: '32', after: '32' }, 'Needles / sharps': { before: '6', after: '6' } }
  const kelVisit = 'vi_sc_adm_kel1'
  for (const s of [
    surgery('sx_sc_done', kelechi, kelVisit, 'V-DEMO-KEL1', 'completed', 'Open appendicectomy', {
      urgency: 'emergency', side: 'Right', scheduledAt: at(76), preOp: allTrue(PRE), who: fullWho, milestones: ms(76), counts,
      items: [{ id: 'sx_it_1', name: 'Ceftriaxone 1g injection', qty: 1, unitPrice: 2500, by: 'Nurse Ifeoma Eze', at: at(75.8) }],
      opNote: { procedure: 'Open appendicectomy', findings: 'Inflamed, non-perforated retrocaecal appendix.', complications: 'None', ebl: '50', drains: 'None', specimens: 'Appendix', sutures: 'Vicryl 2/0 to fascia, nylon 3/0 to skin', histology: 'Appendix sent for histology', photography: 'None', postOp: 'Vitals 4-hourly, IV fluids until oral intake, analgesia, mobilise day 1.', reviewOn: new Date(now + 2 * 24 * H).toISOString().slice(0, 10), signedBy: okafor, signedAt: at(74.5) },
      recovery: { obs: [{ bp: '124/80', pulse: '96', spo2: '97', pain: '5', ...stampAt(74.4) }, { bp: '120/78', pulse: '90', spo2: '98', pain: '4', ...stampAt(74) }], aldrete: { activity: 2, respiration: 2, circulation: 2, consciousness: 2, oxygen: 2 }, dischargedAt: at(73.8), dischargedBy: 'Nurse Ifeoma Eze', destination: 'Ward' },
      events: [{ id: 'sx_e1', at: at(80), kind: 'booked', text: 'Booked for Open appendicectomy', by: okafor }, { id: 'sx_e2', at: at(74.5), kind: 'op_note', text: 'Operation note saved', by: okafor }, { id: 'sx_e3', at: at(73.8), kind: 'recovery_discharge', text: 'Discharged from recovery to Ward (Aldrete 10)', by: 'Nurse Ifeoma Eze' }],
    }),
    surgery('sx_sc_recovery', garba, 'vi_sc_adm_gar5', 'V-DEMO-GAR5', 'recovery', 'Inguinal herniorrhaphy', {
      side: 'Left', anaesthesia: 'Spinal', scheduledAt: at(3), preOp: allTrue(PRE), who: fullWho, milestones: ms(2.6), counts,
      opNote: { procedure: 'Left inguinal herniorrhaphy (mesh repair)', findings: 'Indirect inguinal hernia, viable contents.', complications: 'None', ebl: '30', drains: 'None', specimens: 'None', sutures: 'Prolene 2/0 mesh fixation, nylon 3/0 skin', postOp: 'Vitals hourly x4, analgesia, may eat when awake.', signedBy: okafor, signedAt: at(1.4) },
      recovery: { obs: [{ bp: '138/86', pulse: '84', spo2: '97', pain: '3', ...stampAt(1.1) }], aldrete: { activity: 1, respiration: 2, circulation: 2, consciousness: 2 } },
      events: [{ id: 'sx_e4', at: at(30), kind: 'booked', text: 'Booked for Inguinal herniorrhaphy', by: okafor }, { id: 'sx_e5', at: at(1.3), kind: 'time', text: 'Out of theatre (to recovery)', by: 'Nurse Ifeoma Eze' }],
    }),
    surgery('sx_sc_theatre', samuel, 'vi_sc_op_sam7', 'V-DEMO-SAM7', 'in_theatre', 'Wound debridement, left leg', {
      urgency: 'urgent', side: 'Left', anaesthesia: 'Spinal', scheduledAt: at(1), preOp: allTrue(PRE), who: { sign_in: allTrue(WHO.sign_in.items), time_out: allTrue(WHO.time_out.items) },
      milestones: { in_theatre: stampAt(0.8), anaesthesia_start: stampAt(0.7), incision: stampAt(0.5) }, counts: { Swabs: { before: '10', after: '' } },
      events: [{ id: 'sx_e6', at: at(4), kind: 'booked', text: 'Booked for Wound debridement, left leg', by: okafor }, { id: 'sx_e7', at: at(0.5), kind: 'time', text: 'Incision (knife to skin)', by: 'Nurse Ifeoma Eze' }],
    }),
    surgery('sx_sc_preop', uche, 'vi_sc_op_uch8', 'V-DEMO-UCH8', 'pre_op', 'Transurethral resection of prostate (TURP)', {
      anaesthesia: 'Spinal', theatre: 'Theatre 2', scheduledAt: at(-3), preOp: { consent: true, fasting: true, allergies: true, iv: true },
      events: [{ id: 'sx_e8', at: at(48), kind: 'booked', text: 'Booked for TURP', by: okafor }],
    }),
    surgery('sx_sc_booked', grace, 'vi_sc_op_gra6', 'V-DEMO-GRA6', 'booked', 'Abdominal myomectomy', {
      surgeonId: 'st_h_doctor_bassey', surgeonName: 'Dr. Bassey', assistant: 'Dr. Okafor', scheduledAt: at(-20), durationMin: 120, notes: 'Two units of blood cross-matched.',
      events: [{ id: 'sx_e9', at: at(20), kind: 'booked', text: 'Booked for Abdominal myomectomy', by: 'Dr. Bassey' }],
    }),
    surgery('sx_sc_cs', funmi, 'vi_sc_adm_fun2', 'V-DEMO-FUN2', 'booked', 'Caesarean section (if labour does not progress)', {
      urgency: 'urgent', surgeonId: 'st_h_doctor_bassey', surgeonName: 'Dr. Bassey', anaesthesia: 'Spinal', theatre: 'Theatre 2', scheduledAt: at(-4),
      events: [{ id: 'sx_e10', at: at(2), kind: 'booked', text: 'Standby booking for caesarean section', by: 'Dr. Bassey' }],
    }),
  ]) await put('surgeries', s)

  for (const [i, [action, ref, actorId, h]] of [
    ['surgery.booked', 'Grace Okoro · Abdominal myomectomy', 'st_h_doctor_bassey', 20],
    ['surgery.op_note', 'Kelechi Amadi · Open appendicectomy', 'st_h_doctor', 74.5],
    ['ward.observation', 'Kelechi Amadi · Surgical Ward', 'st_h_nurse_relief', 2],
    ['ward.partograph', 'Funmilayo Adeyemi · Maternity Ward', 'st_h_nurse', 0.5],
    ['diagnostics.released', 'Malaria parasite · Chiamaka Obi', 'st_h_lab', 0.7],
  ].entries()) await put('audit_log', { id: `au_sc_${i}`, hospitalId: P, branchId: B, action, ref, actorId, at: at(h) })

  await hospitals.put({ ...(await hospitals.get(HOSPITAL_ID)), demoShowcaseSeeded: true })
  await tx.done
}
