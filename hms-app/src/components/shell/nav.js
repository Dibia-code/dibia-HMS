import { PERM } from '@/auth/permissions'

export const MODULES = {
  mortuary: { label: 'Mortuary', accent: 'var(--muted-4)' },
  overview: { label: 'Dashboard', accent: 'var(--muted-4)' },
  reception: { label: 'Reception', accent: 'var(--mod-reception)' },
  cashier: { label: 'Cashier', accent: 'var(--mod-cashier)' },
  pharmacy: { label: 'Pharmacy', accent: 'var(--mod-pharmacy)' },
  admin: { label: 'Admin', accent: 'var(--mod-admin)' },
  workstation: { label: 'Workstation', accent: 'var(--muted-4)' },
  doctor: { label: 'Doctors', accent: 'var(--mod-doctor)' },
  nursing: { label: 'Nursing', accent: 'var(--mod-nursing)' },
  laboratory: { label: 'Laboratory', accent: 'var(--mod-lab)' },
}

export const NAV = [
  {
    module: 'overview',
    items: [{ to: 'dashboard', label: 'Dashboard', icon: 'dashboard', perm: PERM.DASHBOARD_VIEW, bottom: true }],
  },
  {
    module: 'mortuary',
    items: [{ to: 'mortuary', label: 'Mortuary', icon: 'dashboard', perm: PERM.DASHBOARD_VIEW,
      wardRoles: ['facility_admin','general_manager','doctor','cashier','mortuary_attendant'] }],
  },
  {
    module: 'reception',
    label: 'Reception',
    items: [
      { to: 'reception', label: 'Register patient', icon: 'userPlus', perm: PERM.PATIENTS_MANAGE, bottom: true },
      { to: 'queue', label: 'Queue', icon: 'queue', perm: PERM.QUEUE_VIEW, bottom: true },
    ],
  },
  {
    module: 'doctor',
    label: 'Doctors',
    items: [
      { to: 'doctor', label: 'Consultations', icon: 'activity', perm: PERM.CLINICAL_WORKSPACE, bottom: true },
      { to: 'ward-rounds', label: 'Ward rounds', icon: 'activity', perm: PERM.CLINICAL_WORKSPACE, wardRoles: ['doctor'] },
      { to: 'theatre', label: 'Surgery', icon: 'activity', perm: [PERM.CLINICAL_WORKSPACE, PERM.BILLING_COLLECT] },
    ],
  },
  {
    module: 'nursing',
    label: 'Nursing',
    items: [
      { to: 'nursing', label: 'Triage and ward', icon: 'queue', perm: [PERM.CLINICAL_WORKSPACE, PERM.WARD_SUPPORT], wardRoles: ['nurse', 'facility_admin', 'ceo_owner', 'super_admin'], bottom: true },
      { to: 'ward-settings', label: 'Ward settings', icon: 'settings', perm: [PERM.SETTINGS_MANAGE, PERM.QUEUE_VIEW] },
    ],
  },
  {
    module: 'laboratory',
    label: 'Laboratory',
    items: [
      { to: 'diagnostics', label: 'Lab worklist', icon: 'activity', perm: PERM.DASHBOARD_VIEW, bottom: true },
      { to: 'laboratory', label: 'Quick lab notes', icon: 'activity', perm: PERM.QUEUE_VIEW, demoRole: 'laboratory_technician' },
    ],
  },
  {
    module: 'cashier',
    label: 'Cashier',
    items: [
      { to: 'cashier', label: 'New payment', icon: 'payment', perm: PERM.BILLING_COLLECT, bottom: true },
      { to: 'bills', label: 'Bills and receipts', icon: 'receipt', perm: PERM.BILLING_VIEW, bottom: true },
    ],
  },
  {
    module: 'pharmacy',
    label: 'Pharmacy',
    items: [
      { to: 'dispensing', label: 'Dispensing', icon: 'pill', perm: PERM.DISPENSE, bottom: true },
      { to: 'pos', label: 'Sell over the counter', icon: 'pos', perm: PERM.POS_SELL, bottom: true },
      { to: 'inventory', label: 'Inventory', icon: 'inventory', perm: PERM.INVENTORY_VIEW, bottom: true },
      { to: 'refund', label: 'Sale refund', icon: 'refund', perm: PERM.POS_REFUND },
      { to: 'customers', label: 'Credit accounts', icon: 'customers', perm: PERM.CUSTOMERS_VIEW },
      { to: 'purchasing', label: 'Purchasing', icon: 'purchasing', perm: PERM.PURCHASING_MANAGE },
      { to: 'stocktaking', label: 'Stocktaking', icon: 'stocktaking', perm: [PERM.STOCKTAKING_MANAGE, PERM.STOCKTAKING_APPROVE] },
      { to: 'warehouse', label: 'Warehouse', icon: 'warehouse', perm: PERM.WAREHOUSE_MANAGE },
    ],
  },
  {
    module: 'workstation',
    label: 'Shift',
    items: [{ to: 'report', label: 'Close shift', icon: 'report', perm: PERM.REPORT_SUBMIT }],
  },
  {
    module: 'admin',
    label: 'Admin',
    items: [
      { to: 'hmo', label: 'HMO receivables', icon: 'receipt', perm: PERM.HMO_MANAGE },
      { to: 'audit', label: 'Audit trail', icon: 'activity', perm: PERM.AUDIT_VIEW },
      { to: 'devices', label: 'Devices', icon: 'monitor', perm: PERM.SETTINGS_MANAGE },
      { to: 'staff', label: 'Staff', icon: 'staff', perm: PERM.STAFF_MANAGE },
      { to: 'branches', label: 'Branches', icon: 'branches', perm: PERM.BRANCHES_MANAGE },
      { to: 'expenses', label: 'Expenses', icon: 'expenses', perm: PERM.EXPENSES_MANAGE },
      { to: 'reports', label: 'Reports', icon: 'reports', perm: PERM.REPORTS_VIEW },
      { to: 'subscription', label: 'Usage and billing', icon: 'subscription', perm: PERM.SUBSCRIPTION_MANAGE },
      { to: 'ceo', label: 'CEO view', icon: 'ceo', perm: PERM.CEO_VIEW },
    ],
  },
  {
    module: 'workstation',
    label: 'Workstation',
    items: [
      { to: 'settings', label: 'Settings & devices', icon: 'settings', perm: PERM.SETTINGS_DEVICES },
    ],
  },
]

const ROUTE_MODULE = new Map()
for (const section of NAV) for (const item of section.items) ROUTE_MODULE.set(item.to, section.module)
ROUTE_MODULE.set('home', 'pharmacy')

export function moduleForRoute(segment, can) {
  if (segment === 'dashboard' || !segment) {
    if (can(PERM.DASHBOARD_ADMIN) || can(PERM.OPERATIONS_REVIEW)) return 'admin'
    if (can(PERM.PATIENTS_MANAGE)) return 'reception'
    if (can(PERM.BILLING_COLLECT)) return 'cashier'
    return 'pharmacy'
  }
  return ROUTE_MODULE.get(segment) || 'admin'
}

const ITEM_MODULE = {
  doctor: 'emr', 'ward-rounds': 'inpatient', nursing: 'inpatient', laboratory: 'laboratory', reception: 'reception', queue: 'queue', cashier: 'cashier', bills: 'cashier',
  dispensing: 'pharmacy', pos: 'pharmacy', inventory: 'inventory', purchasing: 'inventory',
  stocktaking: 'inventory', warehouse: 'inventory', refund: 'pharmacy', customers: 'inventory',
  hmo: 'billing', expenses: 'billing', reports: 'reports',
}

export function visibleNav(can, moduleCodes, backendEnabled = false, pharmacyCollectPayments = true, roles = [], hospitalId) {
  const pharmacyStaff = roles.some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))
  const moduleGating = (backendEnabled || Array.isArray(moduleCodes)) && !(backendEnabled && !navigator.onLine)
  return NAV.map((s) => ({ ...s, items: s.items.filter((it) => {
    if (it.wardRoles && !roles.some((role) => it.wardRoles.includes(role)) &&
        !(it.to === 'nursing' && can(PERM.WARD_SUPPORT))) return false
    if (it.demoRole && (hospitalId !== 'hosp_demo' || !roles.includes(it.demoRole))) return false
    if (it.to === 'diagnostics' && (hospitalId !== 'hosp_demo' || !roles.some((role) => ['facility_admin', 'laboratory_technician'].includes(role)))) return false
    if (it.to === 'doctor' && !can(PERM.SETTINGS_MANAGE) && !roles.includes('doctor')) return false
    if (it.to === 'ward-settings' && !can(PERM.SETTINGS_MANAGE) && !roles.includes('nurse')) return false
    if (!can(it.perm)) return false
    if (it.to === 'cashier' && !can(PERM.BILLING_VIEW)) return false
    if (!pharmacyCollectPayments && !can(PERM.SETTINGS_MANAGE) && pharmacyStaff && ['pos', 'refund', 'cashier'].includes(it.to)) return false
    const required = ITEM_MODULE[it.to]
    return !moduleGating || !required || moduleCodes?.includes(required)
  }) })).filter((s) => s.items.length > 0)
}

