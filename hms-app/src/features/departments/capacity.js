export function availability(site,now){
 const age=now-site.updated
 if(!Number.isFinite(age)||age<0||age>=600000)return 'Unknown or stale · call now'
 return site.beds>0 ? site.beds+' beds reported · call to confirm' : 'Full · contact an alternative now'
}
export function capacityRights(roles,desk,can = () => false){
 const admin=roles.some(r=>['facility_admin','ceo_owner','super_admin'].includes(r))
 const appointed=roles.includes('general_manager') && can('operations.review')
 const manager=admin || (appointed && can('training.capacity'))
 return {manager,report:manager||roles.includes('nurse')||(desk&&roles.includes('receptionist')),
   schedule:admin||(appointed && can('training.appointments'))||roles.some(r=>['doctor','receptionist'].includes(r))}
}
export function book(slot,existing,now){
 const time=Date.parse(slot+'+01:00')
 if(!Number.isFinite(time)||time<=now)throw Error('Choose a future appointment in Lagos time.')
 if(existing.some(a=>a.slot===slot && a.status!=='Declined'))throw Error('Time already proposed. Choose another slot.')
 return {slot,status:'Awaiting patient confirmation'}
}
