import test from 'node:test'
import assert from 'node:assert/strict'
import {complaintOrder} from '../src/lib/complaintOrder.js'
test('oldest onset first with stable ties and original wording',()=>{
 assert.equal(complaintOrder('Pain for 6 hours; Fever 3 days; Cough 1 week; Rash 7 days'),'Cough 1 week\nRash 7 days\nFever 3 days\nPain for 6 hours')
})
test('no guessing when a duration is missing, multiple, ranged or a frequency',()=>{
 for(const line of ['Cough','Cough 2-4 days','Cough 2 days worse for 3 hours','Cough every 2 hours','Cough 1.5 weeks'])assert.equal(complaintOrder('Pain 1 hour; '+line),null)
})
