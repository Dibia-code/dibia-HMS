import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registrationContact as save, needsContact} from '../src/lib/contact.js'
test('routine contact accepts local and international numbers and rejects missing contact',()=>{
  for(const phone of ['0803 000 0000','+2348030000000']) assert.equal(save({phone}).phone,phone)
  for(const phone of ['', 'bad','080']) assert.throws(()=>save({phone}))
})
test('guardian number never becomes the patient login number',()=>{
  const data={contactOwner:'Parent',kinPhone:'08030000000',phone:'08030000001'}
  assert.throws(()=>save(data))
  const saved=save({...data,kinName:'Test Parent'})
  assert.equal(saved.phone,'')
  assert.equal(saved.kinPhone,data.kinPhone)
  assert.equal(needsContact(saved),false)
})
test('missing contacts prompt follow-up without keeping stale details or chasing declined contact',()=>{
  const row=save({contactOwner:'Unavailable',phone:'08030000000',contactReason:'No phone'})
  assert.equal(row.phone,'')
  assert.ok(needsContact(row))
  assert.ok(needsContact({identityPending:true}))
  assert.ok(!needsContact({...row,contactReason:'Declined'}))
  assert.ok(!needsContact({...row,phone:'08030000000'}))
})
test('one guardian phone finds separate child records in reception and lab',async()=>{
  const {patientMatches}=await import('../src/lib/intake.js')
  const {searchPatients}=await import('../src/lib/patients.js')
  const siblings=['A','B'].map(id=>({id,fullName:'Test '+id,kinPhone:'0803 000 0000'}))
  for(const lookup of [patientMatches,searchPatients]) assert.equal(lookup(siblings,'+2348030000000').length,2)
})
