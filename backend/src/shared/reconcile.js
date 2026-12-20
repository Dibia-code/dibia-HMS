export function patientConflict(original,next){
  return !Number.isSafeInteger(next.revision) || next.revision!==(original.revision || 0)+1
}
export function canDispense(line,previous,requested){
  return !!line && line.status!=='cancelled' && Number.isSafeInteger(requested) && requested>0 &&
    Number.isSafeInteger(previous) && previous>=0 && previous+requested<=Number(line.qty)
}

// Flush up to the first decision that must succeed before dependent writes.
export function orderedBatch(entries,limit) {
  const boundary = entries.findIndex(entry => ['patients','dispensings','payments'].includes(entry.entity))
  return entries.slice(0, boundary < 0 ? limit : Math.min(limit,boundary+1))
}
