export function patientConflict(original,next){
  return !Number.isSafeInteger(next.revision) || next.revision!==(original.revision || 0)+1
}
export function canDispense(line,previous,requested){
  return !!line && line.status!=='cancelled' && Number.isSafeInteger(requested) && requested>0 &&
    Number.isSafeInteger(previous) && previous>=0 && previous+requested<=Number(line.qty)
}
