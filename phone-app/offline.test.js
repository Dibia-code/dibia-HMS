const test=require('node:test')
const assert=require('node:assert/strict')
const {DatabaseSync}=require('node:sqlite')
const {mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {gunzipSync}=require('node:zlib')
const {openDrafts,offlineAllowed}=require('./offline.ts')
test('restart preserves drafts, scopes accounts and only acknowledges a sent revision',async t=>{
 const root=mkdtempSync(tmpdir()+'/dibia-')
 t.after(()=>rmSync(root,{recursive:true,force:true}))
 let db
 function open(){
   db=new DatabaseSync(root+'/draft.db')
   return {execSync:s=>db.exec(s),runSync:(s,...p)=>db.prepare(s).run(...p),getAllSync:(s,...p)=>db.prepare(s).all(...p)}
 }
 let repo=openDrafts(open(),'training',()=>crypto.randomUUID())
 repo.edit('v1','pulse','7',1)
 repo.edit('v1','pulse','72',2)
 db.close()
 const storage=open()
 repo=openDrafts(storage,'training',()=>crypto.randomUUID())
 assert.deepEqual(repo.read('v1'),{pulse:'72'})
 assert.deepEqual(openDrafts(storage,'other',()=>crypto.randomUUID()).read('v1'),{})
 repo.expire(100)
 assert.equal(repo.pending(),1)
 await assert.rejects(repo.flush(async()=>{throw Error('offline')}))
 assert.equal(repo.pending(),1)
 await repo.flush(async bytes=>{
   const [sent]=JSON.parse(gunzipSync(bytes))
   assert.equal(sent.value,'72')
   repo.edit('v1','pulse','73',3)
   return [sent.id]
 })
 assert.equal(repo.pending(),1)
 assert.deepEqual(repo.read('v1'),{pulse:'73'})
 await repo.flush(async bytes=>JSON.parse(gunzipSync(bytes)).map(e=>e.id))
 assert.equal(repo.pending(),0)
 repo.expire(100)
 assert.deepEqual(repo.read('v1'),{})
 db.close()
})
test('offline access requires prior approval, the same identity and an unexpired lease',()=>{
 const lease={scope:'training',approved:true,verified:50,expires:70}
 assert.ok(offlineAllowed(lease,'training',60))
 assert.ok(!offlineAllowed(lease,'other',60))
 assert.ok(!offlineAllowed(lease,'training',70))
 assert.ok(!offlineAllowed(lease,'training',40))
 assert.ok(!offlineAllowed({...lease,approved:false},'training',60))
})
