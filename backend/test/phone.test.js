import test from 'node:test'
import assert from 'node:assert/strict'
import {phoneTasks} from '../src/shared/index.js'
test('phone allowlist respects denied permissions and keeps desktop tasks off phones',()=>{
 const roles=['nurse','doctor','laboratory_technician','receptionist','general_manager']
 for(const [i,task] of ['Triage','Prescribing','Specimen barcode','Patient search','Approvals'].entries())
   assert.ok(phoneTasks({roles:[roles[i]]}).includes(task))
 assert.equal(phoneTasks({roles}).length,17)
 assert.deepEqual(phoneTasks({roles:['doctor'],denies:['patients.manage']}),[])
 for(const role of ['cashier','inventory_officer','super_admin','__proto__','unknown'])
   assert.deepEqual(phoneTasks({roles:[role],grants:['patients.manage']}),[])
 assert.deepEqual(phoneTasks({roles:['branch_manager','facility_admin']}),['Approvals','Alerts'])
})
