const day=value=>new Date(+new Date(value)+3600000).toISOString().slice(0,10)
export const reminder=row=>'Appointment reminder · '+day(row.scheduledAt)+' '+new Date(row.scheduledAt).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit'})+' WAT'
export function checkBooking(old,row,policy,others,now=Date.now()){
 const time=Date.parse(row.scheduledAt)
 if(!Number.isFinite(time)||!row.clinicianId||!row.departmentId||!row.patientId||
   row.revision!==(old?.revision||0)+1 || (old && (old.status!=='scheduled'||old.patientId!==row.patientId||old.branchId!==row.branchId))) throw Error('Refresh appointment details.')
 if(row.status!=='scheduled'){
   if(!old||!['missed','cancelled','arrived'].includes(row.status)||
     time!==+new Date(old.scheduledAt)||['clinicianId','departmentId'].some(key=>row[key]!==old[key])||
     (row.status==='missed'&&time>now)||(row.status==='arrived'&&(!row.visitId||day(now)!==day(time)))) throw Error('Invalid appointment transition.')
   return
 }
 if(time<now||!(policy.days||[1,2,3,4,5]).includes(new Date(time+3600000).getUTCDay()))throw Error('Choose a future clinic day.')
 const same=others.filter(r=>r.id!==row.id&&['scheduled','arrived'].includes(r.status)&&day(r.scheduledAt)===day(time))
 if(same.some(r=>+new Date(r.scheduledAt)===time&&(r.clinicianId===row.clinicianId||r.patientId===row.patientId)))throw Error('Time already booked.')
 const limit=policy.limit??20
 if(!Number.isInteger(limit)||same.filter(r=>r.departmentId===row.departmentId&&r.clinicianId===row.clinicianId).length>=limit)throw Error('Daily clinic limit reached.')
}
