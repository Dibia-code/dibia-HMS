const messages=new Map([
  ['critical','Critical result waiting. Open Dibia.'],
  ['admission','Admission waiting. Open Dibia.'],
  ['handover','Handover waiting. Open Dibia.'],
  ['observation','Observation overdue. Open Dibia.'],
  ['medicine','Medicine round overdue. Open Dibia.'],
  ['approval','Approval waiting. Open Dibia.'],
  ['payment','Payment confirmed. Open Dibia.']
])
export function notification({kind}){
  if(!messages.has(kind)) throw Error('Unsupported alert')
  return {title:'Dibia',body:messages.get(kind)}
}
