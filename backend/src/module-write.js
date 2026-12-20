import {advanceDiagnostic,diagnosticServices} from './diagnostics.js'
import {nextStage,stageBlockers} from './surgery.js'
import {settlement} from './billing.js'
import {hospitalConfig} from './hospital.js'
import {getDomainRecord} from './supabase-store.js'

function check(ok) {
  if(!ok)throw Error('Review the current clinical record and your permissions.')
}

export function nextDiagnostic(current,data,actor,policy){
  const last=data.history?.at(-1)
  const action=last?.action
  check(current && current.revision+1===data.revision && action)
  const verifier=actor.roles.includes('facility_admin')
  check(verifier || (actor.roles.includes('laboratory_technician') &&
    !['approveCredit','release','sign','cancel','return','amend'].includes(action)))
  const notice=data.notifications?.at(-1)
  const input={detail:last.detail,report:data.report,channel:notice?.channel,acknowledgement:notice?.acknowledgement}
  const saved=advanceDiagnostic({...current,...policy},action,input,{...actor,userId:actor.id},new Date().toISOString(),data.specimenId)
  delete saved.paymentRequired
  delete saved.emergency
  delete saved.paid
  return saved
}

export async function moduleWrite(client,entity,data,action,actor,tenant,settings) {
  check(action!=='delete')
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`${tenant}:${entity}:${data.id}`])
  const get=(entity,id)=>getDomainRecord(tenant,entity,id,client)
  const old=await get(entity,data.id)
  check(action==='create' ? !old : old && !old.deleted)
  if(entity==='diagnostic_services'){
    check(data.id===tenant+':'+data.serviceId && Number.isSafeInteger(data.priceKobo) && data.priceKobo>=0)
    if(actor.roles.includes('facility_admin'))return data
    check(old?.labHeadId===actor.id && actor.roles.includes('laboratory_technician'))
    return {...old,escalationMinutes:data.escalationMinutes,fields:old.fields.map((field,i)=>{
      const {criticalLow,criticalHigh}=data.fields[i]
      check([criticalLow,criticalHigh].every(n=>n==null || Number.isFinite(n)))
      return {...field,criticalLow,criticalHigh}
    })}
  }
  const visit=await get('visits',data.visitId)
  check(visit && !visit.deleted && visit.patientId===data.patientId && visit.branchId===data.branchId)
  check(!old || (old.visitId===data.visitId && old.patientId===data.patientId && old.branchId===data.branchId))
  if(entity==='surgeries') {
    check(data.procedure?.trim() && data.revision===(old?.revision || 0)+1)
    if(!old)check(data.status==='booked' && data.bookedBy===actor.id)
    else if(data.status!==old.status){
      check(!['completed','cancelled'].includes(old.status))
      check(data.status==='cancelled' || (data.status===nextStage(old.status) && !stageBlockers(data,data.status).length))
    }
    return data
  }
  if(!old){
    check(data.status==='ordered' && data.revision===1 && visit.status!=='closed')
    const clinician=data.source==='clinical'
    check(clinician ? actor.roles.includes('doctor') && (visit.route?.doctorId ?
      [actor.id,actor.staffId].includes(visit.route.doctorId) : visit.route?.doctor ? actor.name===visit.route.doctor : visit.status==='with_doctor') :
      actor.roles.some(role=>['facility_admin','laboratory_technician'].includes(role)))
    const serviceId=data.service?.id
    const configured=await get('diagnostic_services',tenant+':'+serviceId)
    const service=configured ? {...configured,id:serviceId} : diagnosticServices.find(s=>s.id===serviceId)
    check(service && !service.deleted && service.active!==false && data.question?.trim())
    const line=visit.charges?.find(c=>c.id===data.id)
    check(line && line.unitPrice===service.priceKobo/100 && line.qty===1)
    return {id:data.id,hospitalId:tenant,branchId:visit.branchId,visitId:visit.id,patientId:visit.patientId,
      visitNo:visit.visitNo,dibiaId:visit.dibiaId,patientName:visit.patientName,source:data.source,location:data.location,
      question:data.question,diagnosis:data.diagnosis,requestDetails:data.requestDetails,requestedSpecimen:data.requestedSpecimen,
      referrer:data.referrer,urgency:data.urgency,clinicianId:clinician?actor.id:null,clinicianName:clinician?actor.name:null,
      service,createdAt:data.updatedAt,updatedAt:data.updatedAt,history:[{action:'ordered',by:actor.id,name:actor.name,at:data.updatedAt}],
      releases:[],revision:1,status:'ordered'}
  }
  const policy={paymentRequired:old.service.kind==='study'?settings.imagingPrepay:settings.laboratoryPrepay,
    emergency:!!(visit.route?.emergency || visit.emergencyHandoff)}
  if(policy.paymentRequired && ['collect','arrive','refer'].includes(data.history?.at(-1)?.action)){
    const payments=await client.query('select attributes,method,status from public.payments where hospital_id=$1 and visit_id=$2 and not is_deleted',[tenant,visit.id])
    policy.paid=settlement(visit,payments.rows.map(r=>({...r.attributes,status:r.status})),hospitalConfig(settings)).balance===0
  }
  return nextDiagnostic(old,data,actor,policy)
}
