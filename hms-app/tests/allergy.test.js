import test from 'node:test'
import assert from 'node:assert/strict'
import { medicationAlerts, enforceAllergies } from '../src/lib/interactions.js'
const patient={allergyList:[{substance:'Penicillin',severity:'severe',reaction:'Anaphylaxis'}]}
test('prescribing and dispensing block penicillins even when an alert was acknowledged',()=>{
 for(const name of ['Amoxicillin','Ampicillin','Co-amoxiclav','Cloxacillin','Augmentin','Amoxil','Ampiclox']){
  for(const line of [{drugName:name},{name},{name:'Test brand',genericName:name}]){
   assert.throws(()=>enforceAllergies(patient,[line],{acknowledged:true}),/blocked/i)
  }
 }
})
test('legacy notes retained, mild and related class warn, unrelated drugs pass',()=>{
 const alerts=(allergies,name)=>medicationAlerts({allergies,drugs:[{name}]})
 assert.equal(alerts('Severe penicillin allergy: anaphylaxis in 2019','Amoxil')[0].severity,'major')
 assert.equal(alerts(patient.allergyList,'Ceftriaxone')[0].severity,'moderate')
 assert.equal(alerts([{substance:'Penicillin',severity:'mild'}],'Amoxicillin')[0].severity,'moderate')
 assert.equal(alerts(patient.allergyList,'Paracetamol').length,0)
})
import {checkRound} from '../src/lib/interactions.js'
test('ward rechecks an existing order at administration, withheld doses remain recordable',()=>{
 const events=[{id:'a',medicine:'Ampicillin'}]
 assert.throws(()=>checkRound(patient,{kind:'administration',orderId:'a',outcome:'given'},events),/Blocked/)
 checkRound(patient,{kind:'administration',orderId:'a',outcome:'held'},events)
})
test('only a named superintendent with reason can override severe dispensing block',()=>{
 const run=(roles,reason)=>enforceAllergies(patient,[{name:'Ampicillin'}],{roles,actorId:'fictional',reason})
 assert.throws(()=>run(['pharmacist'],'reviewed'),/Blocked/)
 assert.throws(()=>run(['superintendent_pharmacist'],'  '),/Blocked/)
 assert.equal(run(['superintendent_pharmacist'],'documented specialist review')[0].severity,'major')
})
