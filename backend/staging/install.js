import {trainingTransfers} from './transfers.js'
import { simulate, providerMode, receive, verifyTest } from './payments.js'
// Separate entry point. No staging endpoints are imported by the normal API.
import { createClient } from '@supabase/supabase-js'
import { mountTrainingConsole, samplePassword } from './console.js'
import { randomUUID } from 'node:crypto'
import { query,transaction } from '../src/supabase-store.js'
import { scheduled } from './identity.js'
import { validateStaging } from './isolation.js'
const env = process.env
if (env.DIBIA_STAGE !== 'staging' || env.RENDER_SERVICE_NAME !== 'dibia-staging-api' ||
    !env.TRAINING_SEED || !env.TEST_PAYMENT_SIGNING_SECRET ||
    new Set([env.JWT_SECRET,env.TRAINING_SEED,env.TEST_PAYMENT_SIGNING_SECRET]).size !== 3 ||
    env.DEMO_MODE !== 'false' || env.AI_SCRIBE_ENABLED === 'true') throw Error('Invalid staging configuration')

validateStaging(env)

async function provision() {
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {auth:{persistSession:false}}).auth.admin
  const {rows} = await query("select code from public.roles where code <> 'platform_super_admin' order by code")
  if (rows.length !== (rows.some(r=>r.code==='mortuary_attendant') ? 20 : 19)) throw Error('Review training roles')
  for (const {code} of rows) {
    const email = code+'@staff.example.com'
    if ((await query('select 1 from auth.users where email=$1 and raw_app_meta_data->>\'dibia_sample_role\'=$2',[email,code])).rowCount) continue
    const password = samplePassword(env.TRAINING_SEED,code)
    const {error} = await admin.createUser({email,password,email_confirm:true,app_metadata:{dibia_sample_role:code}})
    if (error) throw Error('Training account unavailable')
  }
  if (!(await query("select 1 from public.tenants where id='dibia_training_v1'")).rowCount) {
    await query('select private.reset_training_hospital()')
  }
}
export async function install(app,auth,requirePermission,rateLimit) {
  const mode=providerMode(env)
  await provision()
  mountTrainingConsole(app,env.TRAINING_SEED,rateLimit)
  await query('create table if not exists private.training_orders(reference text primary key, state jsonb not null, hospital_id text references public.tenants(id) on delete cascade)')
  if(mode==='simulator') trainingTransfers(app,auth,requirePermission,env.TEST_PAYMENT_SIGNING_SECRET)
  if (mode==='paystack-test') {
    app.post('/staging/webhook',async(req,res)=>{
      try {
        const ref=req.body?.data?.reference
        if(typeof ref!=='string' || !/^TEST-[a-f0-9-]{36}$/.test(ref)) return res.sendStatus(400)
        await transaction(async client=>{
          const {rows}=await client.query('select state from private.training_orders where reference=$1 for update',[ref])
          if(!rows.length) throw Error('Unknown order')
          const state=rows[0].state
          await receive(req.rawBody,req.get('x-paystack-signature'),env.PAYSTACK_SECRET_KEY,
            id=>verifyTest(id,env.PAYSTACK_SECRET_KEY),state)
          await client.query('update private.training_orders set state=$2 where reference=$1',[ref,state])
        })
        res.sendStatus(200)
      } catch {res.sendStatus(400)}
    })
  }
  app.post('/staging/payments',auth,requirePermission('billing.collect'),async(req,res)=>{
    if(req.auth.tenantId!=='dibia_training_v1') return res.sendStatus(403)
    try {
      if(mode==='simulator') return res.json(await simulate(req.body.amount,req.body.scenario,env.TEST_PAYMENT_SIGNING_SECRET))
      const reference='TEST-'+randomUUID()
      if(req.body.amount!==300000) return res.sendStatus(400)
      const state={reference,status:'pending',amount:300000,balance:0,credits:0,expires:Date.now()+900000}
      await query('insert into private.training_orders(reference,state,hospital_id) values($1,$2,$3)',[reference,state,req.auth.tenantId])
      const headers={Authorization:'Bearer '+env.PAYSTACK_SECRET_KEY,'Content-Type':'application/json'}
      const result=await fetch('https://api.paystack.co/transaction/initialize',{
        method:'POST',headers,body:JSON.stringify({reference,email:'cashier@staff.example.com',amount:req.body.amount,currency:'NGN'})
      })
      const payload=await result.json()
      if(!result.ok || !payload.status) return res.sendStatus(502)
      res.json({reference:payload.data.reference,redirect:payload.data.authorization_url,status:'pending'})
    } catch {res.sendStatus(400)}
  })
  app.post('/internal/staging-reset', async (req,res)=>{
    try {
      if (!await scheduled(String(req.get('authorization')||'').replace(/^Bearer /,''))) return res.sendStatus(403)
      await transaction(async client=>{
        await client.query("select pg_advisory_xact_lock(hashtextextended('training_schedule',0))")
        const due = await client.query("select 1 from public.tenants where id='dibia_training_v1' and created_at < date_trunc('day',now() at time zone 'UTC') at time zone 'UTC'")
        if (due.rowCount) await client.query('select private.reset_training_hospital()')
      })
      res.sendStatus(204)
    } catch { res.sendStatus(503) }
  })
}
