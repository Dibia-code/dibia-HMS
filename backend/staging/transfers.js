import {randomUUID} from 'node:crypto'
import {transaction,getDomainRecord,saveDomainRecord,appendSyncChange} from '../src/supabase-store.js'
import {hospitalConfig} from '../src/hospital.js'
import {settlement} from '../src/billing.js'
import {simulate} from './payments.js'

export async function transfer(client,tenant,actor,request,key) {
  const {visitId,reference,scenario}=request
  if(!visitId || typeof visitId!=='string') throw Error('Missing visit')
  await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',['payment-visit:'+tenant+':'+visitId])
  const staff=(await client.query('select id,branch_id from public.staff where hospital_id=$1 and auth_user_id=$2 and active and not is_deleted',[tenant,actor])).rows[0]
  const visit=await getDomainRecord(tenant,'visits',visitId,client)
  if(!staff || !visit || visit.deleted || !staff.branch_id || staff.branch_id!==visit.branchId) throw Error('Unavailable')
  const settings=(await client.query('select value from public.hospital_settings where hospital_id=$1',[tenant])).rows[0]?.value || {}
  const ledger=await client.query('select attributes,status from public.payments where hospital_id=$1 and visit_id=$2 and not is_deleted',[tenant,visitId])
  const amount=Math.round(100*settlement(visit,ledger.rows.map(r=>({...r.attributes,status:r.status})),hospitalConfig(settings)).balance)
  const existing=await client.query("select state from private.training_orders where hospital_id=$1 and state->>'visitId'=$2 and (reference=$3 or ($3 is null and state->>'status'='pending')) order by state->>'expires' desc limit 1 for update",[tenant,visitId,reference||null])
  let state=existing.rows[0]?.state
  if(reference && !state) throw Error('Unknown reference')
  if(state?.status==='pending' && (Date.now()>=state.expires || amount!==state.amount)){
    state.status='expired'
    await client.query('update private.training_orders set state=$2 where reference=$1',[state.reference,state])
    if(!reference) state=null
  }
  if(!state){
    if(!Number.isSafeInteger(amount)||amount<2) throw Error('No balance')
    const ref='TEST-'+randomUUID()
    state={reference:ref,visitId,amount,status:'pending',expires:Date.now()+900000,account:'TEST-'+ref.slice(5,13),settled:false}
    await client.query('insert into private.training_orders(reference,state,hospital_id) values($1,$2,$3)',[ref,state,tenant])
  }
  if(!scenario || !reference || state.status!=='pending') return state
  const result=await simulate(amount,scenario,key,reference)
  state.status=result.status
  if(result.status==='success' && result.balance===amount && Date.now()<state.expires){
    const now=new Date().toISOString()
    const payment={id:reference,receiptNo:reference,hospitalId:tenant,branchId:visit.branchId,visitId,
      patientId:visit.patientId,amountMinor:amount,amount:amount/100,collectedBy:staff.id,paidAt:now,createdAt:now,
      status:'completed',channel:'patient_self_service',providerReference:reference,method:'transfer',
      methods:[{method:'transfer',amount:amount/100,confirmed:true,reference}],test:true}
    await saveDomainRecord(client,tenant,'payments',reference,payment)
    await appendSyncChange(client,tenant,'payments',reference,'create',payment,actor)
    state.receipt=reference
  } else if(result.status==='success') state.status='late'
  await client.query('update private.training_orders set state=$2 where reference=$1',[reference,state])
  return state
}

export function trainingTransfers(app,auth,permission,key){
  app.post('/staging/transfers',auth,permission('billing.collect'),async(req,res)=>{
    if(req.auth.tenantId!=='dibia_training_v1') return res.sendStatus(403)
    try {
      res.json(await transaction(client=>transfer(client,req.auth.tenantId,req.auth.sub,req.body,key)))
    } catch { res.sendStatus(409) }
  })
}
