// Never derive the tenant from a record being read.
export function workspaceReader(session) {
  if (!session) return null
  const { userId, hospitalId, roles, branchId, permGrants, permDenies } = session
  return { sub: userId, tenantId: hospitalId, roles, branchId, permGrants, permDenies }
}
