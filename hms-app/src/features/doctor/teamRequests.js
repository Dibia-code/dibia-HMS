// Browser rehearsal only. Requests do not allocate blood or give chart access.
import {eligibleDoctors,consultationRoute} from '../../lib/consultation.js'
export const kinds=['Blood bank','Consult','Co-manage','Hand over']
export const components=['Red cells','Plasma','Platelets','Whole blood']
export function targets(departments){
  return departments.flatMap(d=>[d,...(d.units||[]).map(unit=>({...d,unit}))])
}
export function destination(departments,request){
  return targets(departments).find(d=>d.id===request.departmentId&&(d.unit?.id||'')===request.unitId)
}
export function recipients(doctors,dept,author){
  if(!dept)return []
  return eligibleDoctors(doctors,dept,dept.unit?.id).filter(d=>d.active!==false&&d.id!==author)
}
export function addressed(r,id){
  if(!id||r.authorId===id)return false
  if(r.status==='Received'||r.status==='Accepted')return r.responderId===id
  return r.recipient ? r.recipient===id : !!r.audience?.includes(id)
}
export function createRequest(requests,input,entry){
  const reason=input.reason?.trim()
  if(!['Urgent','Routine'].includes(input.urgency))throw Error('Choose urgency.')
  if(!reason||reason.length>1000||!kinds.includes(input.kind))throw Error('Choose a request and enter the reason.')
  const blood=input.kind==='Blood bank'
  if(blood&&(!components.includes(input.component)||!Number.isInteger(input.units)||input.units<1||input.units>99))throw Error('Select a component and enter a whole number of units.')
  if(!blood&&(!input.departmentId||(!input.recipient&&!input.audience?.some(id=>id&&id!==entry.authorId))||input.recipient===entry.authorId))throw Error('Choose another doctor in the receiving team.')
  if(requests.some(r=>['Pending','Received'].includes(r.status)&&r.kind===input.kind&&(input.kind==='Hand over'||(blood?r.component===input.component:r.recipient===input.recipient&&r.departmentId===input.departmentId&&r.unitId===input.unitId))))throw Error('A matching request is already waiting for a response.')
  return [...requests,{...input,reason,...entry,status:'Pending'}]
}
export function respond(visit,id,actor,decision,note,dept,now){
  const clinical=visit.clinical||{}
  const req=clinical.teamRequests?.find(r=>r.id===id)
  const update=decision==='Update'&&req?.kind==='Co-manage'&&req.status==='Accepted'
  const received=req?.kind==='Consult'&&req.status==='Received'
  if(!req||(!update&&!received&&req.status!=='Pending')||visit.status==='closed'||visit.deleted)throw Error('This request is no longer open.')
  const blood=req.kind==='Blood bank'
  if(blood?!actor.lab:(!actor.doctor||!addressed(req,actor.id)||!recipients([actor],dept,req.authorId).length))throw Error('Receiving team access required.')
  if(decision==='Receive'){
    if(req.kind!=='Consult'||received)throw Error('Already received or unavailable.')
    return {...visit,updatedAt:now,clinical:{...clinical,revision:(clinical.revision||0)+1,
      teamRequests:clinical.teamRequests.map(r=>r!==req?r:{...r,status:'Received',by:actor.name,responderId:actor.id,receivedAt:now})}}
  }
  if(update){
    if(!note.trim())throw Error('Write a progress note.')
    const entry={by:actor.name,authorId:actor.id,at:now,text:note.trim()}
    return {...visit,updatedAt:now,clinical:{...clinical,revision:clinical.revision+1,
      teamRequests:clinical.teamRequests.map(r=>r!==req?r:{...r,updates:[...(r.updates||[]),entry]})}}
  }
  if(decision==='Decline'&&!blood&&!req.recipient&&!received)throw Error('Only a named recipient can decline for themselves.')
  if(!['Accept','Decline'].includes(decision)||(!note.trim()&&(decision==='Decline'||req.kind==='Consult')))throw Error('Enter a response for the requesting doctor.')
  const result={...visit,updatedAt:now,clinical:{...clinical,revision:(clinical.revision||0)+1,
    teamRequests:clinical.teamRequests.map(r=>r.id!==id?r:{...r,status:decision==='Decline'?'Declined':blood?'Acknowledged':'Accepted',reply:note.trim(),by:actor.name,responderId:actor.id,respondedAt:now})}}
  if(req.kind==='Hand over'&&decision==='Accept'){
    if((visit.route?.doctorId||null)!==req.fromDoctor||visit.route?.departmentId!==req.fromDepartment||visit.route?.unitId!==req.fromUnit)
      throw Error('Assignment changed. Ask the current team to review.')
    result.route={...visit.route,...consultationRoute(dept,req.unitId,actor),emergency:!!visit.route?.emergency}
    // Preserve the prior author's unsigned note separately. Never sign it for them.
    for(const key of ['draft','roundDraft'])if(clinical[key]){
      result.clinical.previousDrafts=[...(result.clinical.previousDrafts||[]),clinical[key]]
      result.clinical[key]=null
    }
  }
  return result
}
