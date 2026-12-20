// Only operational fields leave the server. Do not include charts, patient identity or staff logins.
const fields = {
  branches: 'id name',
  staff: 'id name active branchId authUserId',
  payments: 'id receiptNo type status branchId visitId cashierId cashierName channel providerReference createdAt syncConflict reversal refundOf refundOfNo reason department amount',
  sales: 'id reference status branchId cashierId cashierName payment total createdAt syncConflict',
  refunds: 'id saleId amount method cashierId cashierName createdAt refundedAt reason branchId syncConflict',
  visits: 'id branchId status type createdAt openedAt',
  products: 'id name quantity reorderLevel branchId',
  shift_reports: 'id branchId cashierName cashierId createdAt variance',
  expenses: 'branchId amount amountMinor createdAt',
}
const pick = (row, keys) => Object.fromEntries(keys.split(' ').filter(k => row[k] != null).map(k => [k, row[k]]))

export function canOversee(auth) {
  return auth.roles?.includes('general_manager') && !auth.permDenies?.includes('operations.review')
}

export async function oversight(load) {
  const result = {}
  for (const [entity, keys] of Object.entries(fields)) {
    result[entity] = (await load(entity)).map(row => {
      const out = pick(row, keys)
      if (entity === 'payments') {
        out.methods = (row.methods || []).map(m => pick(m,'method amount confirmed'))
        out.lines = (row.lines || []).map(l => pick(l,'type department'))
      }
      if (entity === 'visits') {
        out.charges = (row.charges || []).map(c => pick(c,'type qty unitPrice taxClass'))
        if (row.admission) out.admission = pick(row.admission,'ward bed admittedAt dischargedAt')
      }
      return out
    })
  }
  return result
}
