import test from 'node:test'
import assert from 'node:assert/strict'
import {news2} from '../src/lib/vitalsChart.js'
const normal={respiratoryRate:16,oxygen:98,systolic:120,pulse:78,temperature:36.8}
test('no adult NEWS2 under 16 or during pregnancy',()=>{
 for(const context of [{age:15},{pregnant:true}])assert.equal(news2({...normal,...context}),null)
})
import {assessVitals,requireVitals} from '../../backend/src/vital-safety.js'
test('impossible readings cannot be overridden',()=>{
 for (const entry of [{bloodPressure:'80/120'},{bloodPressure:'100/100'},{bloodPressure:'301/100'},{pulse:800},{temperature:3.8},{temperature:46},{oxygen:101},{respiratoryRate:121}])
   assert.throws(()=>requireVitals({...entry,confirmed:true,reason:'checked'},20))
})
test('emergencies save only after explicit review and remain flagged',()=>{
 for (const entry of [{bloodPressure:'70/40'},{pulse:350},{temperature:25},{oxygen:84},{respiratoryRate:120}]) {
   assert.throws(()=>requireVitals(entry,20))
   assert.ok(requireVitals({...entry,confirmed:true,reason:'repeated'},20).length)
 }
 assert.deepEqual(assessVitals(normal,16),[])
 assert.deepEqual(assessVitals(normal,5),['paediatric review'])
})
