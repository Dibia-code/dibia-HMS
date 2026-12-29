import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewSheet} from '../src/features/inventory/sheet.js'
import {draftStore} from '../src/components/shell/draftStore.js'
import {patientCopy} from '../src/features/care/download.js'

test('liquid and consumable imports with quoted names',()=>{
  const rows=reviewSheet('name,form,quantity,sellingPrice,rx,controlled\r\n"Sample, liquid",liquid,12,500,yes,no\r\nSyringe,supply,100,40,no,no',[])
  assert.deepEqual(rows.map(row=>row.errors),[[],[]])
  assert.equal(rows[0].item.name,'Sample, liquid')
})
test('reject incomplete, ambiguous or oversized files',()=>{
  for(const file of ['drug,price\nA,2','name,sellingPrice\n"A,10','name,sellingPrice\nA,2,3','name,sellingPrice\n'+'A,3\n'.repeat(501)]) assert.throws(()=>reviewSheet(file,[]))
})
test('flag bad rows, dates, duplicates and prices',()=>{
  const rows=reviewSheet('name,sellingPrice,expiryDate\nA,1,\na,2,\nB,,\nC,4,2026-02-30\nD,-1,',[{name:'A'}])
  assert.ok(rows.every(r=>r.errors.length))
})
test('draft recovery survives reopening, stays scoped and clears on discard',async()=>{
  const data=new Map()
  const open=async()=>({get:(_,k)=>structuredClone(data.get(k)),put:(_,v)=>data.set(v.key,structuredClone(v)),delete:(_,k)=>data.delete(k)})
  const a=draftStore(open,'staff1')
  await Promise.all([a.write('lab',{text:'old'}),a.write('lab',{text:'latest'})])
  assert.equal([...data.values()][0].secret.extractable,false)
  assert.deepEqual(await draftStore(open,'staff1').read('lab'),{text:'latest'})
  assert.equal(await draftStore(open,'staff2').read('lab'),null)
  assert.equal(await a.read('reception'),null)
  await a.write('lab',null)
  assert.equal(await a.read('lab'),null)
  await a.write('lab',{text:'old'})
  for(const entry of data.values())entry.until=0
  assert.equal(await a.read('lab'),null)
  assert.equal(data.size,0)
})
test('summary excludes internal fields and unavailable receipts',()=>{
  const result=patientCopy({patientId:'private',visits:[{status:'closed',actor:'private'}]})
  assert.equal(JSON.stringify(result).includes('private'),false)
  assert.equal('receipts' in result,false)
})
import {groupFiles,uniqueMatch} from '../src/features/reception/scanGroups.js'
import {selectRecords,printable} from '../src/features/departments/patientArchive.js'
test('folder matching never merges names or ambiguous identifiers',()=>{
  const groups=groupFiles(['A/23/one.pdf','A/23/two.jpg','A/23/DBA-ABCD-1234.png','A/24/one.pdf'].map(webkitRelativePath=>({webkitRelativePath,name:webkitRelativePath.split('/').pop()})))
  assert.deepEqual(groups.map(g=>[g.code,g.files.length]),[['23',2],['DBA-ABCD-1234',1],['24',1]])
  const patients=[{fullName:'A',legacy:[{sourceId:'23'}]},{fullName:'A',importSource:'23',dibiaId:'24'}]
  assert.equal(uniqueMatch(patients,'23'),null)
  assert.equal(uniqueMatch(patients,'A'),null)
  assert.equal(uniqueMatch(patients,'24'),patients[1])
})
test('facility print excludes unrelated patients, other facilities, staff and drafts',()=>{
  const archive={format:1,facility:'a',tables:{patients:[{hospital_id:'a',id:'1',first_name:'<sample>'},{hospital_id:'a',id:'2'}],visits:[
    {hospital_id:'a',patient_id:'1',attributes:{clinical:{draft:'omit',consultation:'signed'}}},
    {hospital_id:'b',patient_id:'1',status:'omit'},{hospital_id:'a',patient_id:'2',status:'omit'}]}}
  assert.throws(()=>selectRecords(archive,'b','1',['visits']))
  assert.throws(()=>selectRecords(archive,'a','1',['staff']))
  assert.equal(selectRecords(archive,'a',null,[]).length,2)
  const html=printable(selectRecords(archive,'a','1',['visits']),'today','a')
  assert.ok(html.includes('signed') && html.includes('&lt;sample&gt;') && !html.includes('omit'))
})
import {beginHandover,locked,handoverKey} from '../src/auth/handover.js'
test('handover clears the outgoing session and keeps a lock across reloads',()=>{
  const data=new Map([['staff','outgoing'],['device','paired']])
  const storage={setItem:(k,v)=>data.set(k,v),getItem:k=>data.get(k),removeItem:k=>data.delete(k)}
  beginHandover(storage,'staff')
  assert.equal(data.has('staff'),false)
  assert.equal(locked(storage),true)
  assert.equal(data.get('device'),'paired')
  storage.removeItem(handoverKey)
  assert.equal(locked(storage),false)
})
