import test from 'node:test'
import assert from 'node:assert/strict'
import { withDemoDoctor } from '../src/lib/runtimeMode.js'
import { hospitalConfig } from '../src/lib/hospital.js'
test('only the browser sample gets the default doctor grade and explicit restrictions win',()=>{
  const h={id:'hosp_demo'}
  assert.equal(hospitalConfig(withDemoDoctor(h,'true')).doctorPolicy.levels.st_h_doctor,'consultant')
  assert.equal(withDemoDoctor(h,'false'),h)
  assert.equal(withDemoDoctor({id:'other'},'true').doctorPolicy,undefined)
  const configured={...h,doctorPolicy:{levels:{},senior:[]}}
  assert.equal(withDemoDoctor(configured,'true'),configured)
})
