import attendance from '../../../../backend/src/departments/d34.js'
import {transition,day} from '../../../../backend/src/departments/core.js'

export const rotaKey='dibia.demo.department.v1.34'
export function myShift(records,user,now){
  const mine=records.filter(r=>r.data.staffId===user.userId)
  const present=mine.filter(r=>r.status==='present')
  if(present.length>1)throw Error('More than one active shift. Check attendance before clocking out.')
  if(present.length)return present[0]
  const today=mine.filter(r=>r.status==='scheduled'&&r.data.date===day(now))
  return today.length===1 ? today[0] : null
}
export function operation(row){
  if(!['scheduled','present'].includes(row?.status))throw Error('Check the shift in attendance.')
  return {op:row.status==='present'?'Clock out':'Clock in',ref:row.ref,version:row.version,fields:{}}
}
export function demoClock(records,requested,user,now){
  const row=myShift(records,user,now)
  if(!row||row.ref!==requested.ref||row.version!==requested.version||row.status!==requested.status)
    throw Error('Shift changed. Reopen attendance.')
  const updated=transition(attendance,row,operation(row),{id:user.userId,roles:user.roles,denied:user.permDenies},now,records)
  return records.map(r=>r===row?updated:r)
}
