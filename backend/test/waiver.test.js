import test from 'node:test'
import assert from 'node:assert/strict'
import {approveWaiver} from '../src/waiver.js'
import {settlement} from '../src/billing.js'
import {hospitalConfig} from '../src/hospital.js'
test('approved full and partial waivers never create cash or refund credit',()=>{
 const visit={charges:[{type:'consultation',qty:1,unitPrice:5000}]}
 const config=hospitalConfig({})
 const due=settlement(visit,[],config).balance
 const input={reason:'Fixture hardship',amount:due,expected:due}
 const decision=approveWaiver(input,due,due)
 const full=settlement({...visit,waiver:decision},[],config)
 assert.equal(full.balance,0)
 assert.equal(full.paid,0)
 assert.equal(full.credit,0)
 assert.equal(settlement({...visit,waiver:{amount:1000}},[],config).balance,due-1000)
 for(const change of [{reason:''},{amount:-1},{amount:due+1},{expected:0},{amount:1.111}])
  assert.throws(()=>approveWaiver({...input,...change},due,due))
 assert.throws(()=>approveWaiver(input,due,0))
})
