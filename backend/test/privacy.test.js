import assert from 'node:assert/strict'
import test from 'node:test'
import * as storage from '../src/supabase-storage.js'
test('all patient attachments use private storage and expiring links',async()=>{
 for (const kind of ['lab','scan','document','photo']) {
  const client = (isPublic)=>({
    getBucket:async name=>{assert.equal(name,'patient-files');return {data:{public:isPublic}}},
    from:name=>{assert.equal(name,'patient-files');return {
      upload:async()=>({}),createSignedUrl:async(path,ttl)=>{assert.equal(ttl,60);assert.match(path,/^training\/sample\//);return {data:{signedUrl:'signed'}}}
    }}
  })
  const file={hospitalId:'training',patientId:'sample',kind,bytes:Buffer.from([255,216,255,217]),type:'image/jpeg'}
  await assert.rejects(storage.storePatientFile(file,client(true)),/private/)
  assert.equal(await storage.storePatientFile(file,client(false)),'signed')
 }
})
