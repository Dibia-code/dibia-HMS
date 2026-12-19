import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
test('staging cannot start under default configuration', async()=>{
 await assert.rejects(import('./install.js'),/Invalid staging configuration/)
})
test('only staging API, no guest mode and visible test label',()=>{
 const read = p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8')
 assert.equal(JSON.parse(read('staging-site/vercel.json')).rewrites[0].destination,'https://dibia-staging-api.onrender.com/:path*')
 assert.match(read('staging-site/package.json'),/VITE_HMS_DEMO_MODE=false/)
 assert.match(read('hms-app/src/main.jsx'),/TEST PAYMENTS/)
})
test('refuse a substituted development database even on the staging service',async()=>{
 const {validateStaging}=await import('./isolation.js')
 const ref='a'.repeat(20)
 const env={STAGING_PROJECT_REF:ref,SUPABASE_URL:'https://'+ref+'.supabase.co',
   DATABASE_URL:'postgresql://postgres.'+ref+'@aws-0-eu-west-2.pooler.supabase.com/postgres'}
 assert.doesNotThrow(()=>validateStaging(env,ref))
 assert.throws(()=>validateStaging(env,'b'.repeat(20)))
 assert.throws(()=>validateStaging({...env,DATABASE_URL:env.DATABASE_URL.replace(ref,'b'.repeat(20))},ref))
 assert.throws(()=>validateStaging({...env,SUPABASE_URL:'https://other.supabase.co'},ref))
})
test('staging payment signatures use a dedicated key',()=>{
 const source=readFileSync(new URL('./install.js',import.meta.url),'utf8')
 assert.ok(source.includes('req.body.scenario,env.TEST_PAYMENT_SIGNING_SECRET'))
 assert.equal(source.includes('req.body.scenario,env.TRAINING_SEED'),false)
})
