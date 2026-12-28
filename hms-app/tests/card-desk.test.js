import test from 'node:test'
import assert from 'node:assert/strict'
import { changeDesk, emptyDesk } from '../src/features/care/desk.js'

test('one stock card per client, with no reuse after loss', () => {
  const issue = (data, who, serial) => changeDesk(data,'issue',who,'desk',serial)
  const active = issue(emptyDesk(),'a','TEST-1001')
  assert.throws(()=>issue(active,'b','TEST-1001'))
  assert.throws(()=>issue(active,'a','TEST-1002'))
  assert.throws(()=>issue(active,'b','unknown'))
  assert.throws(()=>changeDesk(active,'report','b','b','TEST-1001'))
  const lost = changeDesk(active,'report','a','a','TEST-1001')
  assert.throws(()=>issue(lost,'b','TEST-1001'))
  assert.equal(issue(lost,'a','TEST-1002').assigned['TEST-1002'],'a')
})
test('arrivals deduplicate, expire, and can be withdrawn separately',()=>{
  const send=(d,id,t)=>changeDesk(d,'request',id,id,null,t)
  const first=send(emptyDesk(),'a',0)
  assert.equal(send(first,'a',100).requests.length,1)
  const two=send(first,'b',1)
  assert.deepEqual(changeDesk(two,'cancel','b','b',null,2).requests,first.requests)
  assert.deepEqual(send(two,'c',900001).requests.map(r=>r.client),['c'])
})
