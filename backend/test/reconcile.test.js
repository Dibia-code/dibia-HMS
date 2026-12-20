import test from 'node:test'
import assert from 'node:assert/strict'
import {patientConflict,canDispense} from '../src/reconcile.js'
test('two workstations retain both versions until reviewed',()=>{
 const original={id:'test',revision:0,fullName:'Example'}
 const first={...original,revision:1,fullName:'Example A'}
 const second={...original,revision:1,fullName:'Example B'}
 assert.equal(patientConflict(original,first),false)
 assert.equal(patientConflict(first,second),true)
 assert.equal(patientConflict(first,{...second,revision:2}),false)
})
test('remaining quantity must be positive and cannot be dispensed twice',()=>{
 const line={id:'line',qty:5}
 assert.ok(canDispense(line,2,3))
 assert.equal(canDispense(line,5,1),false)
 assert.equal(canDispense(line,1,-1),false)
 assert.equal(canDispense({...line,status:'cancelled'},0,1),false)
})

import * as shared from '../src/shared/index.js'
test('portable package keeps the server safety checks and stops before dependent stock',()=>{
 assert.equal(shared.canDispense,canDispense)
 assert.equal(shared.hasPermission({roles:['nurse'],permission:'billing.collect'}),false)
 const queue=['audit_log','dispensings','batches'].map(entity=>({entity}))
 assert.deepEqual(shared.orderedBatch(queue,10),queue.slice(0,2))
 assert.deepEqual(shared.orderedBatch(queue,1),queue.slice(0,1))
})
