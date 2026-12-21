import test from 'node:test'
import assert from 'node:assert/strict'
import {permits,validPolicy} from '../src/shared/doctor-level.js'
test('only drafts for students and ungraded doctors, senior actions for registrars and consultants',()=>{
 const rule={levels:{s:'student',h:'house_officer',r:'registrar',c:'consultant'},senior:['prescribe','discharge']}
 assert.ok(validPolicy(rule))
 assert.ok(!validPolicy({...rule,levels:{s:'admin'}}))
 for(const id of ['s','unknown']){
  assert.ok(permits(rule,id,'draft'))
  for(const task of ['sign','prescribe','order','discharge'])assert.equal(permits(rule,id,task),false)
 }
 assert.ok(permits(rule,'h','sign'))
 assert.equal(permits(rule,'h','prescribe'),false)
 assert.ok(permits(rule,'r','prescribe'))
 assert.ok(permits(rule,'c','discharge'))
})
