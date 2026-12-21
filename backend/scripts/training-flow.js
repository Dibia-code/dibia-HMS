// Runs only inside the private test namespace prepared by staging-smoke.sh.
import { request } from 'node:http'
import { createServer } from 'node:https'
import { readFileSync } from 'node:fs'
import { once } from 'node:events'
import { randomBytes } from 'node:crypto'
import { spawn } from 'node:child_process'
import jwt from 'jsonwebtoken'
import pg from 'pg'
import assert from 'node:assert/strict'

const host='127.0.0.1'
const endpoint='https://127.0.0.1:8765'
const pgUrl='postgres://postgres@'+host+':5432/postgres'
const token=role=>jwt.sign({role},process.env.GOTRUE_JWT_SECRET,{expiresIn:300})
const db=new pg.Client({connectionString:pgUrl})
const service=token('service_role')
const proxy=createServer({key:readFileSync('/run/fixture.key'),cert:readFileSync(process.env.NODE_EXTRA_CA_CERTS)},(req,res)=>{
  const port=req.url.startsWith('/auth/v1/')?9999:4000
  const upstream=request({host,port,path:req.url.replace(/^\/auth\/v1/,''),headers:req.headers,method:req.method},r=>{
    res.writeHead(r.statusCode,r.headers)
    r.pipe(res)
  })
  upstream.on('error',()=>res.writeHead(502).end())
  req.pipe(upstream)
})
let server
let phase='database'
try {
  await db.connect()
  proxy.listen(8765,host)
  await once(proxy,'listening')
  server=spawn(process.execPath,['src/server.js'],{stdio:'ignore',env:{
    DATABASE_URL:pgUrl,SUPABASE_URL:endpoint,NODE_EXTRA_CA_CERTS:process.env.NODE_EXTRA_CA_CERTS,SUPABASE_SECRET_KEY:service,
    SUPABASE_PUBLISHABLE_KEY:token('anon'),DIBIA_ASSISTANT:'guide',NODE_ENV:'test',JWT_SECRET:randomBytes(40).toString('hex')
  }})
  phase='API readiness'
  for(let i=0;i<50;i++){
    if(await fetch(endpoint+'/health').then(r=>r.ok).catch(()=>false))break
    if(server.exitCode!==null)throw Error()
    await new Promise(resolve=>setTimeout(resolve,200))
  }
  phase='synthetic account creation'
  const accounts=[]
  for(const {code} of (await db.query("select code from public.roles where code <> 'platform_super_admin'")).rows){
    const email=code+'@staff.example.com'
    const password=randomBytes(28).toString('hex')
    const result=await fetch(endpoint+'/auth/v1/admin/users',{method:'POST',headers:{Authorization:'Bearer '+service,'Content-Type':'application/json'},
      body:JSON.stringify({email,password,email_confirm:true,app_metadata:{dibia_sample_role:code}})})
    assert.ok(result.ok)
    accounts.push({identifier:email,password,code})
  }
  assert.equal(accounts.length,19)
  phase='seed'
  await db.query('select private.reset_training_hospital()')
  const sessions={}
  for(const {identifier,password,code} of accounts) {
    phase='login'
    const login=await fetch(endpoint+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier,password})})
    assert.equal(login.status,200)
    const {accessToken,user}=await login.json()
    assert.deepEqual(user.roles,[code])
    assert.equal(user.hospitalId,'isolated_fixture_v1')
    phase='help'
    const headers={Authorization:'Bearer '+accessToken,'Content-Type':'application/json'}
    sessions[code]={user,headers}
    const help=await fetch(endpoint+'/assistant/help',{method:'POST',headers,body:JSON.stringify({topic:'sync'})})
    assert.equal(help.status,200)
    if(code==='doctor'||code==='cashier'){
      const bill=await fetch(endpoint+'/assistant/help',{method:'POST',headers,body:JSON.stringify({topic:'transfer'})})
      assert.equal(bill.status,code==='doctor'?403:200)
    }
  }
  phase='registration'
  const push=async(role,entity,op,payload,allowed=true)=>{
    const opId=randomBytes(16).toString('hex')
    const response=await fetch(endpoint+'/sync',{method:'POST',headers:sessions[role].headers,
      body:JSON.stringify({ops:[{opId,recordId:payload.id,entity,op,payload}]})})
    phase=entity+' '+op+' '+role+' '+response.status+' rev '+(payload.revision||payload.clinical?.revision||0)+' expected '+allowed+' status '+(payload.status||'')
    assert.equal(response.status,200)
    const result=await response.json()
    phase+=' code '+(result.rejected?.[0]?.code||'ack')
    if(allowed)assert.deepEqual(result.acked,[opId])
    else assert.equal(result.rejected.length,1)
    return result
  }
  const branchId=sessions.receptionist.user.branchId
  const person={id:'test-registration',branchId,firstName:'Training',lastName:'Visitor',dibiaId:'TRAIN-001'}
  const legacy={...person,id:'fixture-old',dibiaId:'TRAIN-OLD',importSource:'OLD1'}
  await push('receptionist','patients','create',legacy,false)
  await push('facility_admin','patients','create',legacy)
  await push('facility_admin','patients','create',{...legacy,id:'second-old',dibiaId:'TRAIN-TWO'},false)
  await push('facility_admin','patients','update',{...legacy,revision:1,legacy:[{sourceId:'OLD2'}]})
  await push('facility_admin','patients','update',{...legacy,revision:2,legacy:[]})
  console.log('PASS restricted import, duplicate prevention, link and undo')
  await push('receptionist','patients','create',person)
  const booking={id:'test-book',branchId,patientId:person.id,clinicianId:'isolated_fixture_v1doctor',departmentId:'dept_gop',status:'scheduled',revision:1,scheduledAt:'2099-01-05T09:00:00.000Z'}
  await push('receptionist','appointments','create',booking)
  await push('receptionist','appointments','create',{...booking,id:'test-conflict'},false)
  const moved={...booking,revision:2,scheduledAt:'2099-01-06T09:00:00.000Z'}
  await push('receptionist','appointments','update',moved)
  await push('receptionist','appointments','update',{...moved,revision:3,status:'cancelled'})
  console.log('PASS book, prevent simultaneous slot, reschedule and cancel')
  const visit={id:'test-visit',patientId:person.id,branchId,route:{department:'General outpatient',doctorId:'isolated_fixture_v1doctor'},status:'waiting'}
  await push('receptionist','visits','create',visit)
  await push('receptionist','visits','update',{...visit,patientId:'isolated_fixture_v12'},false)
  const vitals={pulse:'72',temperature:'37',bloodPressure:'120/80'}
  const clinical={revision:1,triage:{vitals,authorId:sessions.nurse.user.id}}
  await push('receptionist','visits','update',{...visit,vitals,clinical},false)
  await push('nurse','visits','update',{...visit,vitals,clinical})
  const signed={...visit,vitals,clinical:{...clinical,revision:2,consultation:{authorId:sessions.doctor.user.id,fields:{plan:'Training follow-up'}}}}
  const setLevel=async level=>{
    const policy={levels:{[sessions.doctor.user.id]:level},senior:['prescribe']}
    const update=await fetch(endpoint+'/settings/hospital',{method:'PATCH',headers:sessions.facility_admin.headers,body:JSON.stringify({doctorPolicy:policy})})
    assert.equal(update.status,200)
  }
  await setLevel('student')
  await push('doctor','visits','update',signed,false)
  await push('doctor','visits','update',{...visit,vitals,clinical,status:'closed'},false)
  await push('doctor','diagnostic_orders','create',{id:'student-order',visitId:visit.id,branchId},false)
  await push('doctor','prescriptions','create',{id:'student-script',visitId:visit.id,branchId,source:'dibia'},false)
  const draft={authorId:sessions.doctor.user.id,fields:{plan:'Practice draft'}}
  await push('doctor','visits','update',{...visit,vitals:{...vitals,flags:[]},clinical:{...clinical,draft,revision:2}})
  await setLevel('house_officer')
  signed.clinical.revision=3
  signed.clinical.draft=null
  await push('doctor','visits','update',signed)
  console.log('PASS student draft, refused signing, discharge, orders and prescriptions')
  await push('doctor','visits','update',{...signed,clinical:{revision:3,consultation:null}},false)
  assert.equal((await db.query("select 1 from public.audit_logs where record_id='test-visit'")).rowCount,4)
  console.log('PASS isolated registration, queue, triage, consultation, audit and refusal cases')
  const rx={id:'rx-test',branchId,visitId:visit.id,patientId:person.id,createdBy:sessions.doctor.user.id,source:'dibia',status:'pending',lines:[{id:'line',drugName:'Amoxicillin',qty:1}]}
  await push('doctor','prescriptions','create',rx,false)
  await setLevel('registrar')
  await push('doctor','prescriptions','create',rx)
  await push('doctor','patients','update',{...person,revision:1,allergies:['Penicillin']})
  const stale=await push('receptionist','patients','update',{...person,revision:1,address:'Fixture'},false)
  assert.equal(stale.rejected[0].code,'patient_conflict')
  assert.deepEqual(stale.rejected[0].current.allergies,['Penicillin'])
  await push('receptionist','patients','update',{...stale.rejected[0].current,revision:2,address:'Fixture'})
  console.log('PASS stale patient rejected and reviewed revision accepted')
  await push('doctor','prescriptions','create',{...rx,id:'rx-block'},false)
  await push('pharmacist','dispensings','create',{id:'dispense-test',branchId,prescriptionId:rx.id,patientId:person.id,drugName:'Amoxicillin',qty:1,lineId:'line'},false)
  console.log('PASS rechecked allergy at prescribing and dispensing')
  const order={id:'test-order',branchId,visitId:visit.id,patientId:person.id,service:{id:'fbc'},source:'clinical',status:'ordered',revision:1,question:'Sample request'}
  const charges=[{id:order.id,qty:1,unitPrice:5000,type:'diagnostics'}]
  await push('doctor','visits','update',{...signed,charges})
  await push('doctor','diagnostic_orders','create',order)
  const collect={...order,revision:2,history:[{action:'collect'}],specimenId:'training-sample'}
  await push('cashier','diagnostic_orders','update',collect,false)
  await push('laboratory_technician','diagnostic_orders','update',collect)
  const surgery={id:'test-case',patientId:person.id,visitId:visit.id,procedure:'Fictional case',branchId,status:'booked',bookedBy:sessions.doctor.user.id,revision:1}
  await push('doctor','surgeries','create',surgery)
  await push('nurse','surgeries','update',{...surgery,revision:2,status:'completed'},false)
  console.log('PASS isolated billed order, specimen collection, theatre booking and denied transitions')
  phase='simulated transfer'
  const {transfer}=await import('../staging/transfers.js')
  await db.query('create table if not exists private.training_orders(reference text primary key, state jsonb not null, hospital_id text references public.tenants(id) on delete cascade)')
  const key=randomBytes(32)
  const cashier=(await db.query("select auth_user_id from public.staff where hospital_id='isolated_fixture_v1' and id=$1",[sessions.cashier.user.id])).rows[0]?.auth_user_id || sessions.cashier.user.id
  const pay=args=>transfer(db,'isolated_fixture_v1',cashier,{visitId:visit.id,amount:1,...args},key)
  const bill=await pay({})
  assert.ok(bill.amount>=500000)
  phase='verified receipt'
  const event={reference:bill.reference,scenario:'duplicate'}
  assert.equal((await pay(event)).receipt,bill.reference)
  assert.equal((await pay(event)).receipt,bill.reference)
  assert.equal((await db.query('select 1 from public.payments where id=$1',[bill.reference])).rowCount,1)
  await push('cashier','payments','update',{id:bill.reference,branchId,visitId:visit.id,status:'void'},false)
  console.log('PASS server bill amount, signed TEST transfer and duplicate receipt prevention')
  phase='welfare fixture'
  const free={...visit,id:'welfare-fixture',charges:[{id:'fee',type:'consultation',qty:1,unitPrice:5000}]}
  await push('receptionist','visits','create',free)
  await push('receptionist','visits','update',{...free,waiver:{amount:5000}},false)
  const approve=async amount=>(await fetch(endpoint+'/visits/welfare-fixture/waiver',{method:'POST',headers:sessions.cashier.headers,
    body:JSON.stringify({amount,expected:5000,reason:'Training hardship'})})).status
  phase='welfare permission'
  assert.equal(await approve(5000),403)
  await db.query("update public.profiles set perm_grants=array['welfare.approve'] where hospital_id='isolated_fixture_v1' and 'cashier'=any(roles)")
  await db.query(`insert into public.hospital_settings(hospital_id,id,value) values('isolated_fixture_v1','settings','{"waiverLimit":5000,"levy":{"enabled":false}}') on conflict(hospital_id) do update set value=excluded.value`)
  phase='welfare approval'
  const resultCode=await approve(5000); phase+=" "+resultCode; assert.equal(resultCode,200)
  phase='welfare repeat'
  assert.equal(await approve(5000),409)
  assert.equal((await db.query("select count(*)::int as n from public.audit_logs where action='welfare.approved'")).rows[0].n,1)
  console.log('PASS explicit welfare permission, forged approval denial and single audited decision')
  phase='reseed'
  await db.query('select private.reset_training_hospital()')
  assert.equal((await db.query("select 1 from public.patients where hospital_id='isolated_fixture_v1'")).rowCount,12)
  console.log('PASS disposable Supabase Auth, 19 staff logins, role checks, 12 synthetic patients and repeat reset')
} catch {
  console.error('Local integration failed during '+phase)
  process.exitCode=1
} finally {
  server?.kill('SIGKILL')
  proxy.close()
  proxy.closeAllConnections()
  await db.end()
}
