import {test} from 'node:test'
import assert from 'node:assert/strict'
import {storeLegacyScan} from '../src/supabase-storage.js'
import {registerLegacyScans} from '../src/legacy-scans.js'
test('private scan storage prevents overwrites, cross-patient path reuse and invalid formats',async()=>{
  const saved=new Set()
  const storage={getBucket:async()=>({data:{public:false}}),from:()=>({upload:async(path,data,options)=>{
    assert.equal(options.upsert,false)
    if(saved.has(path))return {error:{error:'Duplicate'}}
    saved.add(path)
    return {}
  }})}
  const put=(id,type='application/pdf')=>storeLegacyScan('a',id,Buffer.from('%PDF-fixture'),type,storage)
  assert.equal((await put('p')).duplicate,false)
  assert.equal((await put('p')).duplicate,true)
  await put('q')
  assert.equal(saved.size,2)
  await assert.rejects(put('p','image/png'))
  await assert.rejects(put('../'))
  storage.getBucket=async()=>({data:{public:true}})
  await assert.rejects(put('p'))
})
test('platform requests require a live grant for this operator and hospital',async()=>{
  const routes={}
  const platformAuth=()=>{}
  registerLegacyScans({post:(path,...handlers)=>{routes[path]=handlers},get:()=>{}},{
    requireRole:()=>{},requirePermission:()=>{},asyncRoute:fn=>fn,platformAuth,
    query:async(sql,args)=>{
      assert.match(sql,/expires_at>now/)
      assert.match(sql,/revoked_at is null/)
      assert.deepEqual(args,['approval','facility','operator'])
      return {rows:[]}
    }
  })
  const [auth,gate]=routes['/platform/tenants/:hospital/scans/:grant/upload/:patient']
  assert.equal(auth,platformAuth)
  let status
  await gate({params:{hospital:'facility',grant:'approval'},auth:{sub:'operator'}},{set(){},status(s){status=s;return this},json(){}},()=>assert.fail('missing grant'))
  assert.equal(status,403)
})
test('temporary import is branch-bound, upload only, and requires an active staff grant',async()=>{
  const routes={}
  let grant=false
  registerLegacyScans({post:(path,...handlers)=>{routes[path]=handlers},get:()=>{}},{
    requireRole:()=>{},requirePermission:permission=>()=>assert.fail('unexpected '+permission),asyncRoute:fn=>fn,
    query:async(sql,args)=>{
      assert.match(sql,/operator_kind='staff'/)
      assert.match(sql,/revoked_at is null and expires_at>now/)
      assert.deepEqual(args,['reception','hospital','branch'])
      return {rows:grant?[{id:'ok'}]:[]}
    }
  })
  const gate=routes['/legacy-scans/:patient'][2]
  const req={method:'POST',get:()=> 'temporary',auth:{sub:'reception',tenantId:'hospital',branchId:'branch'}}
  let allowed=false
  const res={status(s){assert.equal(s,403);return this},json(){}}
  await gate(req,res,()=>{allowed=true})
  assert.equal(allowed,false)
  grant=true
  await gate(req,res,()=>{allowed=true})
  assert.equal(allowed,true)
  assert.throws(()=>gate({...req,method:'GET'},res,()=>{}),/settings.manage/)
})

test('standing staff access, timed support and targeted branch revocation',async()=>{
  const routes={}
  const calls=[]
  registerLegacyScans({post:(path,...handlers)=>{for(const p of [path].flat())routes[p]=handlers.at(-1)},get:()=>{}},{
    requireRole:()=>{},requirePermission:()=>{},asyncRoute:fn=>fn,recordAudit:async()=>{},
    query:async(sql,args)=>{calls.push({sql,args});return {rows:[{id:'helper'}],rowCount:1}}
  })
  const run=(path,operatorKind)=>routes[path]({path,auth:{sub:'admin',tenantId:'h',branchId:'b'},body:{operatorKind,email:'a@example.org'}},{json:x=>x})
  for(const kind of ['staff','platform']){
    await run('/scan-grants',kind)
    assert.match(calls.at(-1).sql,/when \$6::text='staff' then 'infinity'::timestamptz else now\(\)\+interval '1 hour'/)
    assert.equal(calls.at(-1).args[5],kind)
    assert.deepEqual(await run('/scan-grants/remove',kind),{revoked:true})
    assert.deepEqual(calls.at(-1).args,['h','b','helper',kind])
  }
})
