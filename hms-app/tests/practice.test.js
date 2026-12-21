import test from 'node:test'
import assert from 'node:assert/strict'
import {readdirSync} from 'node:fs'
import {advance} from '../src/features/demo/practice.js'
const dir=new URL('../src/features/demo/practice/',import.meta.url)
for(const file of readdirSync(dir)){
 const {default:flow}=await import(new URL(file,dir))
 test(flow.name+' exercise rejects unsafe actions and preserves separate authors',()=>{
  let records=[]
  for(const step of flow.steps){
   const actor=step.roles.find(r=>!step.distinct||r!==records.at(-1)?.actor)
   const choices=Object.keys(step.options)
   const safe=choices.find(c=>!step.options[c])
   assert.ok(choices.length>=2&&actor&&safe)
   assert.throws(()=>advance(flow,records,'unassigned',safe))
   if(step.distinct) assert.throws(()=>advance(flow,records,records.at(-1).actor,safe),/different/)
   for(const c of choices.filter(c=>step.options[c]))assert.throws(()=>advance(flow,records,actor,c))
   records=advance(flow,records,actor,safe)
   assert.equal(records.at(-1).actor,actor)
  }
  assert.equal(records.length,flow.steps.length)
  assert.throws(()=>advance(flow,records,'chief','repeat'))
 })
}
