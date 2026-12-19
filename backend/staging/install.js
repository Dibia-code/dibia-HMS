// Separate entry point. No staging endpoints are imported by the normal API.
import { createClient } from '@supabase/supabase-js'
import { createHmac } from 'node:crypto'
import { query,transaction } from '../src/supabase-store.js'
import { scheduled } from './identity.js'
const env = process.env
if (env.DIBIA_STAGE !== 'staging' || env.RENDER_SERVICE_NAME !== 'dibia-staging-api' ||
    env.SUPABASE_URL !== 'https://' + env.STAGING_DEV_REF + '.supabase.co' ||
    !env.DATABASE_URL?.includes(env.STAGING_DEV_REF) || !env.TRAINING_SEED ||
    env.DEMO_MODE !== 'false' || env.AI_SCRIBE_ENABLED === 'true') throw Error('Invalid staging configuration')

async function provision() {
  const admin = createClient(env.SUPABASE_URL, env.SUPABASE_SECRET_KEY, {auth:{persistSession:false}}).auth.admin
  const {rows} = await query("select code from public.roles where code <> 'platform_super_admin' order by code")
  if (rows.length !== 19) throw Error('Review training roles')
  for (const {code} of rows) {
    const email = code+'@staff.example.com'
    if ((await query('select 1 from auth.users where email=$1 and raw_app_meta_data->>\'dibia_sample_role\'=$2',[email,code])).rowCount) continue
    const password = createHmac('sha256',env.TRAINING_SEED).update(code).digest('base64url')+'!aB2'
    const {error} = await admin.createUser({email,password,email_confirm:true,app_metadata:{dibia_sample_role:code}})
    if (error) throw Error('Training account unavailable')
  }
  if (!(await query("select 1 from public.tenants where id='dibia_training_v1'")).rowCount) {
    await query('select private.reset_training_hospital()')
  }
}
export async function install(app,auth) {
  await provision()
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
