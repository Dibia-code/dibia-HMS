import test from 'node:test'
import assert from 'node:assert/strict'
import {enrol,unlock} from '../src/auth/deskPin.js'

const user={userId:'a',name:'Sample',branchId:'b',roles:['receptionist'],permGrants:[],permDenies:['export']}
function fixture(){
  const store=new Map()
  return {
    get:(_,key)=>structuredClone(store.get(key)),
    put:(_,row)=>store.set(row.key,structuredClone(row)),
    delete:(_,key)=>store.delete(key)
  }
}
test('PIN preserves permission limits, binds to device and expires',async()=>{
  const db=fixture()
  const save=(profile=user)=>enrol(db,profile,'d','secret','123456')
  await assert.rejects(save({...user,roles:['super_admin']}))
  await assert.rejects(save({...user,mustChangePassword:true}))
  await assert.rejects(save({...user,permGrants:['export']}))
  await save()
  const read=credential=>unlock(db,'desk:a','123456',()=>credential)
  await assert.rejects(read('wrong'))
  assert.deepEqual((await read('secret')).permDenies,['export'])
  const row=db.get('meta','desk:a')
  assert.equal(row.keyMaterial.extractable,false)
  row.created-=9*3600000
  db.put('meta',row)
  await assert.rejects(read('secret'))
})
test('five failed PIN attempts require fresh sign-in',async()=>{
  const db=fixture()
  await enrol(db,user,'d','secret','123456')
  for(let i=0;i<5;i++)await assert.rejects(unlock(db,'desk:a','123457',()=> 'secret'))
  assert.equal(db.get('meta','desk:a'),undefined)
  await assert.rejects(unlock(db,'desk:a','123456',()=> 'secret'))
})
