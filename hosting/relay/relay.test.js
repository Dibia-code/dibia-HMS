import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {generateKeyPair} from 'jose'
import {workstation,route} from './relay.js'

test('three simulated peers, two paths, origin-only server acknowledgement and preserved conflicts',async()=>{
 const directory=new Map()
 let time=100
 const machines=[]
 for(const name of ['nurse','relay','doctor']){
   const sign=await generateKeyPair('ES256')
   const box=await generateKeyPair('ECDH-ES')
   directory.set(name,{facility:'test',status:'approved',until:200,sign:sign.publicKey,box:box.publicKey})
   machines.push(workstation(name,sign.privateKey,box.privateKey,directory,()=>time))
 }
 const [nurse,relay,doctor]=machines
 const change={id:randomUUID(),revision:1,record:'fictional-visit',pulse:71}
 const packet=await nurse.save('doctor',change)
 assert.equal(JSON.stringify(packet).includes(change.record),false)
 assert.equal(route('image',false),'wait')
 assert.equal(route('text',false),'bluetooth')
 assert.equal(route('text',true),'wifi')
 const forwarded=await relay.receive(packet)
 assert.equal(relay.records.size,0)
 assert.equal(await doctor.receive(forwarded),'received')
 assert.equal(await doctor.receive(packet),'duplicate')
 assert.equal(nurse.pending.size,1)
 const other=await nurse.save('doctor',{...change,id:randomUUID(),pulse:72})
 assert.equal(await doctor.receive(other),'review')
 assert.equal(doctor.review.size,1)
 const ledger=new Set()
 const ack=async op=>{ledger.add(op.id);return op.id}
 await nurse.sync(ack)
 await nurse.sync(ack)
 assert.equal(ledger.size,2)
 assert.equal(nurse.pending.size,0)
 await assert.rejects(doctor.receive({...packet,body:packet.body+'x'}))
 directory.get('doctor').facility='other'
 await assert.rejects(doctor.receive(packet))
 directory.get('doctor').facility='test'
 directory.get('nurse').status='revoked'
 await assert.rejects(doctor.receive(packet))
 directory.get('nurse').status='approved'
 time=201
 await assert.rejects(doctor.receive(packet))
})
