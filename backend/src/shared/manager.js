// A time limit belongs to one grant so dropping a separate field cannot extend it.
export const managerDuties = {
  'manager.expenses': ['expenses.manage'],
  'manager.purchasing': ['purchasing.manage'],
  'manager.stock': ['inventory.view'],
  'manager.inventory': ['inventory.view', 'inventory.manage'],
  'manager.audit': ['audit.view'],
  'manager.capacity': ['training.capacity'],
  'manager.appointments': ['training.appointments'],
  'manager.deposit': ['training.deposit'],
}

export function dutyName(grant) {
  return typeof grant === 'string' ? grant.split('@')[0] : ''
}

export function expandGrants(roles = [], grants = [], denies = [], now = Date.now()) {
  const appointed = roles.includes('general_manager') && !denies.includes('operations.review')
  return grants.flatMap(grant => {
    if (typeof grant !== 'string') return []
    const key = dutyName(grant)
    if (!key.startsWith('manager.')) return [grant]
    if (!appointed || !Object.hasOwn(managerDuties, key) || denies.includes(key) || denies.includes(grant)) return []
    if (grant !== key) {
      const expiry = grant.slice(key.length + 1)
      if (!/^\d{13}$/.test(expiry) || now >= Number(expiry)) return []
    }
    return managerDuties[key]
  })
}
