export function referralNames(rows, hospitalId, branchId) {
  const names = new Map()
  for (const row of rows) {
    if (!hospitalId || row.hospitalId !== hospitalId || row.deleted || (branchId && row.branchId !== branchId)) continue
    const name = row.referrer?.facility
    if (typeof name !== 'string') continue
    const label = name.trim().replace(/\s+/g, ' ')
    if (label) names.set(label.toLowerCase(), label)
  }
  return [...names.values()].sort((a,b) => a.localeCompare(b))
}
