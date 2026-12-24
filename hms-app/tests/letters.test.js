import test from 'node:test'
import assert from 'node:assert/strict'
import {documentLetter,visitLetter} from '../src/features/departments/letters.js'
const signed={ref:'D1',status:'signed',data:{patient:'TEST09',signedBy:'doctor-A',destination:'Clinic · ROUTE-01',review:'PRIVATE',summary:'Follow up',medicines:'None',allergies:'Unknown',indication:'FBC'},history:[{action:'Draft referral'},{actor:'doctor-A',at:1700000000000,action:'Sign document'}]}
test('no printing a draft or mismatched signature',()=>{
  assert.equal(documentLetter({...signed,status:'draft'}),null)
  assert.equal(documentLetter({...signed,data:{...signed.data,signedBy:'other'}}),null)
})
test('referral prints the request without internal review and route id',()=>{
  const text=documentLetter(signed).lines.join(' ')
  assert.match(text,/Clinic.*FBC.*Follow up/s)
  assert.doesNotMatch(text,/PRIVATE|ROUTE-01/)
})
test('discharge includes outstanding results and plan',()=>{
  const d=documentLetter({...signed,data:{...signed.data,eventDate:'2026-01-01',diagnosis:'Sample',course:'Stable',pendingResults:'Culture',followUp:'Friday'},history:[{action:'Draft discharge'},signed.history[1]]})
  assert.match(d.lines.join(' '),/Culture.*Friday/)
})
test('signed visit only uses intended referral fields',()=>{
  const note={author:'Training doctor',at:1700000000000,fields:{destination:'referral',presentingComplaint:'Eye pain',destinationDetail:'PRIVATE',assessment:'PRIVATE'}}
  assert.match(JSON.stringify(visitLetter(note,{fullName:'Test'},'V1')),/Eye pain/)
  assert.doesNotMatch(JSON.stringify(visitLetter(note,{fullName:'Test'},'V1')),/PRIVATE/)
  assert.equal(visitLetter({...note,fields:{destination:'review'}}),null)
})
