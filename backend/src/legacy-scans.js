import {randomUUID} from 'node:crypto'
import express from 'express'
import {storeLegacyScan,readExportFile} from './supabase-storage.js'

export function registerLegacyScans(app,{auth,platformAuth,platformAudit,requireRole,requirePermission,asyncRoute,query,recordAudit}) {
  const admin=[auth,requireRole('facility_admin','ceo_owner','super_admin'),requirePermission('patients.manage'),requirePermission('settings.manage')]
  app.post(['/scan-grants','/scan-grants/remove'],...admin,asyncRoute(async(req,res)=>{
    const {tenantId,branchId,sub}=req.auth
    const email=String(req.body?.email||'').trim()
    if(!branchId || !email || !['staff','platform'].includes(req.body.operatorKind)) return res.sendStatus(400)
    const staff=req.body?.operatorKind==='staff'
    const {rows}=staff ? await query(`select id from public.profiles where active and lower(email)=lower($1)
      and hospital_id=$2 and branch_id=$3`,[email,tenantId,branchId]) : await query(`select id from public.profiles where active and lower(email)=lower($1)
      and roles @> array['platform_super_admin']::text[]`,[email])
    if(rows.length!==1 || rows[0].id===sub) return res.status(400).json({message:'Check the operator email and selected account type.'})
    if(req.path==='/scan-grants/remove'){
      await recordAudit(tenantId,sub,'scan.remove_requested','branch',branchId,{operator:rows[0].id})
      const {rowCount}=await query(`update private.scan_grants set revoked_at=now() where hospital_id=$1 and branch_id=$2
        and operator_id=$3 and operator_kind=$4 and revoked_at is null and expires_at>now()`,[tenantId,branchId,rows[0].id,req.body.operatorKind])
      return res.json({revoked:rowCount>0})
    }
    const id=randomUUID()
    await recordAudit(tenantId,sub,'scan.grant_requested','branch',branchId,{operator:rows[0].id,id})
    await query(`insert into private.scan_grants(id,hospital_id,branch_id,approved_by,operator_id,operator_kind,expires_at)
      values ($1,$2,$3,$4,$5,$6,case when $6::text='staff' then 'infinity'::timestamptz else now()+interval '1 hour' end)`,[id,tenantId,branchId,sub,rows[0].id,staff?'staff':'platform'])
    res.json({id})
  }))
  app.post('/scan-grants/revoke',...admin,asyncRoute(async(req,res)=>{
    const {tenantId,branchId,sub}=req.auth
    await recordAudit(tenantId,sub,'scan.revoke_all','branch',branchId)
    await query('update private.scan_grants set revoked_at=now() where hospital_id=$1 and branch_id=$2 and revoked_at is null',[tenantId,branchId])
    res.json({revoked:true})
  }))
  const platform='/platform/tenants/:hospital/scans/:grant'
  const gate=[platformAuth,asyncRoute(async(req,res,next)=>{
    res.set('Cache-Control','private, no-store')
    const {rows}=await query(`select g.branch_id from private.scan_grants g join public.tenants t on t.id=g.hospital_id
      where g.id=$1 and g.hospital_id=$2 and g.operator_id=$3 and g.operator_kind='platform' and g.revoked_at is null and g.expires_at>now()
      and t.status='active'`,[req.params.grant,req.params.hospital,req.auth.sub])
    if(!rows.length)return res.status(403).json({message:'Ask the facility for an active import approval.'})
    req.scanBranch=rows[0].branch_id
    next()
  })]
  app.post(platform+'/match',...gate,asyncRoute(async(req,res)=>{
    const code=String(req.body?.code||'').trim()
    if(!/^[a-zA-Z0-9_-]{1,100}$/.test(code))return res.sendStatus(400)
    const {rows}=await query(`select id,first_name,last_name,dibia_id,date_of_birth from public.patients
      where hospital_id=$1 and branch_id=$2 and not is_deleted and
      (dibia_id=$3 or attributes->>'importSource'=$3 or exists
        (select 1 from jsonb_array_elements(attributes->'legacy') entry where entry->>'sourceId'=$3)) limit 2`,
      [req.params.hospital,req.scanBranch,code])
    await platformAudit(req.auth.sub,'scan.match','hospital',req.params.hospital,{grant:req.params.grant,count:rows.length})
    if(rows.length!==1)return res.status(409).json({message:'No unique match. Check the patient ID with the facility.'})
    res.json(rows[0])
  }))
  const raw=express.raw({type:['image/jpeg','image/png','application/pdf'],limit:'10mb'})
  app.post(platform+'/upload/:patient',...gate,raw,asyncRoute(async(req,res)=>{
    const {hospital,patient,grant}=req.params
    const {rows}=await query('select id from public.patients where hospital_id=$1 and branch_id=$2 and id=$3 and not is_deleted',[hospital,req.scanBranch,patient])
    if(rows.length!==1)return res.sendStatus(404)
    await platformAudit(req.auth.sub,'scan.upload_requested','hospital',hospital,{grant,patient})
    const result=await storeLegacyScan(hospital,patient,req.body,req.get('Content-Type'))
    await platformAudit(req.auth.sub,'scan.uploaded','hospital',hospital,{grant,patient,...result})
    res.json(result)
  }))
  const base='/legacy-scans/:patient'
  const delegated=asyncRoute(async(req,res,next)=>{
    const {sub,tenantId,branchId}=req.auth
    if(!branchId)return res.sendStatus(403)
    const {rows}=await query(`select id from private.scan_grants where operator_id=$1 and hospital_id=$2
      and branch_id=$3 and operator_kind='staff' and revoked_at is null and expires_at>now() limit 1`,[sub,tenantId,branchId])
    if(!rows.length)return res.status(403).json({message:'Ask your hospital administrator for import access.'})
    next()
  })
  const access=[auth,requirePermission('patients.manage'),(req,res,next)=>req.method==='POST' && req.get('X-Dibia-Import')==='temporary'
    ? delegated(req,res,next) : requirePermission('settings.manage')(req,res,next),
    asyncRoute(async(req,res,next)=>{
      res.set('Cache-Control','private, no-store')
      const {tenantId,branchId}=req.auth
      if(process.env.DIBIA_LEGACY_SCANS!=='true' || !branchId || !/^[A-Za-z0-9_-]{1,100}$/.test(req.params.patient))
        return res.status(403).json({message:'Scan import requires an enabled branch.'})
      const {rows}=await query('select id from public.patients where hospital_id=$1 and branch_id=$2 and id=$3 and not is_deleted',[tenantId,branchId,req.params.patient])
      if(rows.length!==1) return res.status(404).json({message:'Sync the patient in this branch first.'})
      next()
    })]
  const audit=(req,action,meta={})=>recordAudit(req.auth.tenantId,req.auth.sub,action,'patients',req.params.patient,meta)
  app.post(base,...access,express.raw({type:['image/jpeg','image/png','application/pdf'],limit:'10mb'}),asyncRoute(async(req,res)=>{
    await audit(req,'scan.upload_requested')
    const result=await storeLegacyScan(req.auth.tenantId,req.params.patient,req.body,req.get('Content-Type'))
    await audit(req,'scan.uploaded',result)
    res.json(result)
  }))
  const pattern=/^[a-f0-9]{64}\.(png|jpg|pdf)$/
  app.get(base,...access,asyncRoute(async(req,res)=>{
    const {rows}=await query(`select split_part(name,'/',4) as file,created_at from storage.objects
      where bucket_id='patient-files' and split_part(name,'/',1)=$1 and split_part(name,'/',2)=$2
      and split_part(name,'/',3)='scan' order by created_at desc`,[req.auth.tenantId,req.params.patient])
    await audit(req,'scan.list')
    res.json(rows.filter(row=>pattern.test(row.file)))
  }))
  app.get(base+'/:file',...access,asyncRoute(async(req,res)=>{
    const {patient,file}=req.params
    if(!pattern.test(file)) return res.sendStatus(404)
    await audit(req,'scan.download',{file})
    const bytes=await readExportFile('patient-files',[req.auth.tenantId,patient,'scan',file].join('/'))
    res.attachment(file).send(bytes)
  }))
}
