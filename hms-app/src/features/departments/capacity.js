export function availability(site,now){
 const age=now-site.updated
 if(!Number.isFinite(age)||age<0||age>=600000)return 'Unknown or stale · call now'
 return site.beds>0 ? site.beds+' beds reported · call to confirm' : 'Full · contact an alternative now'
}
export function capacityRights(roles,desk){
 const manager=roles.some(r=>['facility_admin','general_manager'].includes(r))
 return {manager,report:manager||roles.includes('nurse')||(desk&&roles.includes('receptionist')),
   schedule:manager||roles.some(r=>['doctor','receptionist'].includes(r))}
}
export function book(slot,existing,now){
 const time=Date.parse(slot+'+01:00')
 if(!Number.isFinite(time)||time<=now)throw Error('Choose a future appointment in Lagos time.')
 if(existing.some(a=>a.slot===slot && a.status!=='Declined'))throw Error('Time already proposed. Choose another slot.')
 return {slot,status:'Awaiting patient confirmation'}
}
