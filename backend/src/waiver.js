import {hospitalConfig} from './hospital.js'
import {settlement} from './billing.js'
import {transaction,getDomainRecord,saveDomainRecord,appendSyncChange} from './supabase-store.js'

export function approveWaiver({reason,amount,expected},balance,limit){
  if(typeof reason!=='string'||reason.trim().length<5||reason.length>250||
     !Number.isSafeInteger(limit)||limit<=0||!Number.isFinite(amount)||amount<=0||
     Math.round(amount*100)/100!==amount||expected!==balance||amount>balance||amount>limit)throw Error('Review balance, reason and limit')
  return {amount,limit,reason:reason.trim(),type:amount===balance?'full':'partial'}
}

export async function waive(req,res){
  const {tenantId,sub,branchId,permGrants,permDenies}=req.auth
  if(!permGrants?.includes('welfare.approve')||permDenies?.includes('welfare.approve'))return res.sendStatus(403)
  const id=req.params.visitId
  try{
    await transaction(async client=>{
      for(const key of [tenantId+':visits:'+id,'payment-visit:'+tenantId+':'+id])
        await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[key])
      const visit=await getDomainRecord(tenantId,'visits',id,client)
      if(!visit||visit.deleted||visit.waiver||visit.status==='closed'||(branchId&&visit.branchId!==branchId))throw Error('Unavailable')
      const config=(await client.query('select value from public.hospital_settings where hospital_id=$1 for share',[tenantId])).rows[0]?.value||{}
      const payments=await client.query('select attributes,status from public.payments where hospital_id=$1 and visit_id=$2 and not is_deleted',[tenantId,id])
      const due=settlement(visit,payments.rows.map(p=>({...p.attributes,status:p.status})),hospitalConfig(config)).balance
      const {reason,...decision}=approveWaiver(req.body,due,config.waiverLimit)
      const at=new Date().toISOString()
      const record={...visit,updatedAt:at,waiver:{...decision,at,approvedBy:sub}}
      await saveDomainRecord(client,tenantId,'visits',id,record)
      await client.query("insert into public.audit_logs(id,hospital_id,actor_id,action,entity,record_id,metadata) values(gen_random_uuid()::text,$1,$2,'welfare.approved','visits',$3,$4::jsonb)",[tenantId,sub,id,JSON.stringify({...decision,reason})])
      await appendSyncChange(client,tenantId,'visits',id,'update',record,sub)
    })
    res.json({ok:true})
  }catch{res.status(409).json({message:'Review the current bill, approval limit and reason.'})}
}
