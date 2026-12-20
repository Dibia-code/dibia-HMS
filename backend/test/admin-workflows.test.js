import test from 'node:test'
import assert from 'node:assert/strict'
import { canReadRecord } from '../src/policy.js'
import { nursingRoster, assignedWard, wardAccess } from '../src/ward-chart.js'

const own = {branchId:'a', cashierId:'ada'}
const other = {...own,cashierId:'bola'}
const pharmacy = {roles:['pharmacy_cashier'],branchId:'a',sub:'ada'}
test('pharmacy desk is personal and branch scoped, including shift reports', () => {
  for (const entity of ['sales','refunds','shift_reports']) {
    assert.ok(canReadRecord(entity,pharmacy,own))
    assert.equal(canReadRecord(entity,pharmacy,other),false)
    assert.equal(canReadRecord(entity,pharmacy,{...own,branchId:'b'}),false)
  }
  for (const entity of ['payments','visits','audit_log','hmo_claims','customers'])
    assert.equal(canReadRecord(entity,pharmacy,own),false)
})
test('owner sees all branches, chief oversight is revocable and branch bound', () => {
  const cashier = {roles:['cashier'],branchId:'a',sub:'bola'}
  const chief = {...cashier,permGrants:['collections.review']}
  assert.equal(canReadRecord('sales',cashier,own),false)
  assert.ok(canReadRecord('sales',chief,own))
  assert.equal(canReadRecord('sales',{...chief,permDenies:['collections.review']},own),false)
  assert.equal(canReadRecord('sales',chief,{...own,branchId:'b'}),false)
  assert.ok(canReadRecord('sales',{roles:['ceo_owner'],branchId:'b'},own))
})
test('ward lead, verified RN, auxiliary and absent cover remain distinct', () => {
  const nurse = {id:'rn',roles:['nurse'],verified:true,branchId:'a'}
  const aux = {id:'aux',roles:['ward_assistant'],desk:true,branchId:'a'}
  const visit = {branchId:'a',type:'inpatient',admission:{ward:'A',admittedAt:'2026-01-01T00:00Z'}}
  const wards = [{name:'A',leadId:'rn',memberIds:['aux']}]
  function access(actor,policy,events=[]) {
    return wardAccess(assignedWard({actor,wards,events,now:Date.parse('2026-01-01T01:00Z'),
      coverKinds:nursingRoster([nurse,aux],policy)},visit))
  }
  assert.equal(access(nurse,'rn_only').nurse,false)
  assert.ok(access(nurse,'rn_only').canTakeDuty)
  assert.equal(access(nurse,'no_rn').canTakeDuty,false)
  assert.ok(access(aux,'no_rn').desk)
  assert.equal(access(aux,'rn_only').canTakeDuty,false)
  assert.equal(access({...aux,id:'outside'},'rn_only').desk,false)
})
