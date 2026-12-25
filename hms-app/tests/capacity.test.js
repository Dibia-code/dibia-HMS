import test from 'node:test'
import assert from 'node:assert/strict'
import {availability,book,capacityRights} from '../src/features/departments/capacity.js'
test('ten minutes expires capacity and zero is full',()=>{
 assert.match(availability({beds:1,updated:0},600000),/Unknown/)
 assert.match(availability({beds:0,updated:0},5),/Full/)
 assert.match(availability({beds:2,updated:0},5),/confirm/)
})
test('delegated desk can report but cannot change prices',()=>{
 assert.equal(capacityRights(['receptionist'],false).report,false)
 assert.deepEqual(capacityRights(['receptionist'],true),{report:true,manager:false,schedule:true})
})
test('booking requires patient response and refuses duplicate or past slots',()=>{
 const slot='2030-12-01T10:00',one=book(slot,[],0)
 assert.match(one.status,/Awaiting/)
 assert.throws(()=>book(slot,[one],0))
 assert.throws(()=>book(slot,[],Date.parse('2031-01-01')))
})
