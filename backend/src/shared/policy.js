import { expandGrants } from './manager.js'
const ALL = new Set([
  'dashboard.view', 'dashboard.admin', 'patients.manage', 'queue.view', 'queue.manage',
  'billing.collect', 'billing.view', 'billing.edit', 'billing.refund', 'pharmacy.dispense', 'pharmacy.approve',
  'audit.view', 'hmo.manage', 'pos.sell', 'pos.refund', 'report.submit', 'inventory.view',
  'inventory.manage', 'purchasing.manage', 'branches.manage', 'warehouse.manage', 'staff.manage',
  'stocktaking.manage', 'stocktaking.approve', 'expenses.manage', 'customers.view', 'customers.manage',
  'reports.view', 'settings.devices', 'settings.manage', 'subscription.manage', 'ceo.view',
])

const ROLE_PERMISSIONS = {
  facility_admin: ALL,
  ceo_owner: ALL,
  super_admin: ALL,
  general_manager: new Set(['dashboard.view','operations.review']),
  branch_manager: new Set(['pharmacy.dispense', 'audit.view', 'hmo.manage', 'dashboard.view', 'patients.manage', 'queue.view', 'queue.manage', 'billing.view', 'billing.collect', 'billing.edit', 'billing.refund', 'pos.sell', 'pos.refund', 'inventory.view', 'inventory.manage', 'purchasing.manage', 'stocktaking.manage', 'stocktaking.approve', 'expenses.manage', 'customers.view', 'customers.manage', 'reports.view', 'staff.manage', 'settings.devices']),
  superintendent_pharmacist: new Set(['pharmacy.dispense', 'pharmacy.approve', 'pos.sell', 'dashboard.view', 'inventory.view', 'inventory.manage', 'settings.devices']),
  pharmacist: new Set(['pharmacy.dispense', 'pos.sell', 'dashboard.view', 'inventory.view', 'inventory.manage', 'settings.devices']),
  inventory_officer: new Set(['dashboard.view', 'inventory.view', 'inventory.manage', 'purchasing.manage', 'stocktaking.manage', 'settings.devices']),
  warehouse_officer: new Set(['dashboard.view', 'warehouse.manage', 'inventory.view', 'stocktaking.manage', 'settings.devices']),
  accountant: new Set(['audit.view', 'hmo.manage', 'dashboard.view', 'billing.view', 'expenses.manage', 'reports.view', 'customers.view', 'customers.manage', 'settings.devices']),
  sales_staff: new Set(['dashboard.view', 'pos.sell', 'inventory.view', 'customers.view', 'settings.devices']),
  ward_assistant: new Set(['dashboard.view']),
  receptionist: new Set(['dashboard.view', 'patients.manage', 'queue.view', 'queue.manage', 'settings.devices']),
  pharmacy_cashier: new Set(['dashboard.view', 'pos.sell', 'pos.refund', 'inventory.view', 'report.submit', 'settings.devices']),
  dispenser: new Set(['pharmacy.dispense', 'dashboard.view', 'inventory.view', 'settings.devices']),
  cashier: new Set(['dashboard.view', 'billing.collect', 'billing.view', 'billing.edit', 'billing.refund', 'report.submit', 'settings.devices']),
  doctor: new Set(['dashboard.view', 'patients.manage', 'queue.view', 'queue.manage']),
  nurse: new Set(['dashboard.view', 'patients.manage', 'queue.view', 'queue.manage']),
  mortuary_attendant: new Set(['dashboard.view']),
  laboratory_technician: new Set(['dashboard.view', 'patients.manage', 'queue.view']),
}

const REQUIRED_BY_ENTITY = {
  branches: ['branches.manage'],
  staff: ['staff.manage'],
  staff_roles: ['staff.manage'],
  patients: ['patients.manage'],
  visits: ['admissions.record', 'patients.manage', 'queue.manage', 'billing.edit', 'pharmacy.dispense'],
  appointments: ['patients.manage', 'queue.manage'],
  payments: ['billing.collect'],
  sales: ['pos.sell'],
  products: ['inventory.manage', 'pos.sell', 'pharmacy.dispense'],
  batches: ['inventory.manage', 'pos.sell', 'pharmacy.dispense'],
  stock_movements: ['inventory.manage', 'pos.sell', 'pharmacy.dispense'],
  prescriptions: ['pharmacy.dispense'],
  dispensings: ['pharmacy.dispense'],
  refunds: ['pos.refund'],
  expenses: ['expenses.manage'],
  customers: ['customers.manage'],
  suppliers: ['purchasing.manage'],
  purchase_orders: ['purchasing.manage'],
  transfers: ['warehouse.manage'],
  stock_counts: ['stocktaking.manage'],
  hmo_claims: ['hmo.manage'],
  devices: ['settings.devices'],
  shift_reports: ['report.submit'],
  complaints: ['patients.manage', 'queue.manage'],
  hr_actions: ['staff.manage'],
  staff_payments: ['staff.manage'],
  settings: ['settings.manage'],
  audit_log: [],
}

const PRIVATE_KEYS = new Set(['password', 'passwordhash', 'pin', 'pinhash', 'token', 'refreshtoken', 'accesstoken', 'secret'])

export function sanitizeSyncPayload(value, depth = 0) {
  if (depth > 24) throw new Error('Record nesting is too deep')
  if (Array.isArray(value)) return value.map((item) => sanitizeSyncPayload(item, depth + 1))
  if (!value || typeof value !== 'object') return value
  const clean = {}
  for (const [key, child] of Object.entries(value)) {
    if (PRIVATE_KEYS.has(key.toLowerCase().replace(/[^a-z]/g, ''))) continue
    clean[key] = sanitizeSyncPayload(child, depth + 1)
  }
  return clean
}

export function canWriteEntity({ entity, operation, roles = [], grants = [], denies = [], pharmacyCollectPayments = true }) {
  const admin = roles.some((role) => ['facility_admin', 'ceo_owner', 'super_admin'].includes(role))
  const pharmacyStaff = roles.some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))
  if (!pharmacyCollectPayments && !admin && pharmacyStaff && ['payments', 'sales', 'refunds'].includes(entity)) return false
  if (operation === 'delete' && !admin && !['staff', 'staff_roles'].includes(entity)) return false
  if(['diagnostic_orders','diagnostic_services','surgeries'].includes(entity)){
    if(operation==='delete' || denies.includes('clinical.workspace'))return false
    if(entity==='surgeries')return roles.some(r=>['doctor','nurse'].includes(r))
    return roles.some(r=>['facility_admin','laboratory_technician'].includes(r)) ||
      (entity==='diagnostic_orders' && operation==='create' && roles.includes('doctor'))
  }
  if (entity === 'audit_log') return operation === 'create'
  const required = REQUIRED_BY_ENTITY[entity]
  if (!required) return false
  const held = new Set()
  for (const role of roles) for (const permission of ROLE_PERMISSIONS[role] || []) held.add(permission)
  for (const permission of expandGrants(roles, grants, denies)) if (typeof permission === 'string') held.add(permission)
  for (const permission of denies) held.delete(permission)
  return required.some((permission) => held.has(permission))
}

export function hasPermission({ permission, roles = [], grants = [], denies = [] }) {
  const held = new Set()
  for (const role of roles) for (const value of ROLE_PERMISSIONS[role] || []) held.add(value)
  for (const value of expandGrants(roles, grants, denies)) if (typeof value === 'string') held.add(value)
  for (const value of denies) held.delete(value)
  return held.has(permission)
}

// The HTTP sync service uses a privileged DB connection, so table RLS does
// not decide what may be downloaded by a workstation.
export function canReadSyncEntity(entity, auth) {
  const can = (permission) => hasPermission({
    permission, roles: auth.roles, grants: auth.permGrants, denies: auth.permDenies,
  })
  if (auth.roles?.length === 1 && auth.roles.includes('mortuary_attendant'))
    return ['hospitals','branches'].includes(entity)
  const managerOnly = auth.roles?.length === 1 && auth.roles.includes('general_manager')
  if (managerOnly) {
    if (['products','batches','stock_movements'].includes(entity)) return can('inventory.view') || can('inventory.manage') || (entity === 'products' && can('purchasing.manage'))
    if (['suppliers','purchase_orders'].includes(entity)) return can('purchasing.manage')
    if (entity === 'stock_counts') return can('stocktaking.manage') || can('stocktaking.approve')
    if (entity === 'transfers') return can('warehouse.manage')
    if (entity === 'devices') return can('settings.devices') || can('settings.manage')
    if (['staff','staff_roles'].includes(entity)) return can('staff.manage')
    if (entity === 'settings') return can('settings.manage')
  }
  const review = auth.roles?.includes('cashier') && can('billing.view') && can('collections.review')
  if(['diagnostic_orders','diagnostic_services','surgeries'].includes(entity)){
    if(auth.permDenies?.includes('clinical.workspace'))return false
    return auth.roles?.some(r=>['doctor','nurse','facility_admin'].includes(r) || (entity!=='surgeries' && r==='laboratory_technician')) || false
  }
  if (entity === 'payments') return can('billing.view')
  if (entity === 'visits') return can('billing.view') || can('queue.view') || can('patients.manage') || can('pharmacy.dispense') || can('reports.view')
  if (['patients','appointments','complaints'].includes(entity)) return can('patients.manage') || can('billing.view') || can('pharmacy.dispense')
  if (['prescriptions','dispensings'].includes(entity)) return can('pharmacy.dispense') || can('patients.manage') || can('reports.view')
  if (entity === 'audit_log') return can('audit.view')
  if (['staff_payments','hr_actions'].includes(entity)) return can('staff.manage')
  if (entity === 'expenses') return can('expenses.manage')
  if (entity === 'customers') return can('customers.view') || can('customers.manage')
  if (entity === 'hmo_claims') return can('hmo.manage')
  if (entity === 'sales' || entity === 'refunds') return review || can('pos.sell') || can('pos.refund') || can('reports.view') || can('ceo.view')
  if (entity === 'shift_reports') return can('report.submit') || can('reports.view') || can('ceo.view')
  return !managerOnly || ['hospitals','branches'].includes(entity)
}

const financial = new Set(['diagnostic_orders','surgeries','visits','sales','refunds','shift_reports','payments','expenses','customers'])
export function canReadRecord(entity, auth, row) {
  // The sync query scopes the tenant. Also reject conflicting payload IDs,
  // even for administrators with cross-branch visibility.
  for (const id of [row?.hospitalId, row?.hospital_id, row?.tenantId, row?.tenant_id]) {
    if (id != null && id !== auth.tenantId) return false
  }
  if (!canReadSyncEntity(entity, auth)) return false
  if (!row || !financial.has(entity)) return true
  const roles = auth.roles || []
  if (roles.some(role => ['facility_admin','ceo_owner','super_admin'].includes(role))) return true
  if (auth.branchId && row.branchId !== auth.branchId) return false
  const can = permission => hasPermission({permission, roles, grants:auth.permGrants, denies:auth.permDenies})
  if (entity === 'shift_reports' && !can('reports.view')) return !!auth.sub && row.cashierId === auth.sub
  if (roles.includes('pharmacy_cashier') && ['sales','refunds'].includes(entity) &&
      !(roles.includes('cashier') && can('collections.review') && can('billing.view'))) {
    return !!auth.sub && row.cashierId === auth.sub
  }
  return true
}
