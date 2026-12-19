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
  for(const {identifier,password,code} of accounts) {
    phase='login'
    const login=await fetch(endpoint+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({identifier,password})})
    assert.equal(login.status,200)
    const {accessToken,user}=await login.json()
    assert.deepEqual(user.roles,[code])
    assert.equal(user.hospitalId,'isolated_fixture_v1')
    phase='help'
    const headers={Authorization:'Bearer '+accessToken,'Content-Type':'application/json'}
    const help=await fetch(endpoint+'/assistant/help',{method:'POST',headers,body:JSON.stringify({topic:'sync'})})
    assert.equal(help.status,200)
    if(code==='doctor'||code==='cashier'){
      const bill=await fetch(endpoint+'/assistant/help',{method:'POST',headers,body:JSON.stringify({topic:'transfer'})})
      assert.equal(bill.status,code==='doctor'?403:200)
    }
  }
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
