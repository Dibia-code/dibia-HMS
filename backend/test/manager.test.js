import assert from 'node:assert/strict'
import test from 'node:test'
import { canOversee, oversight } from '../src/oversight.js'
import { canReadSyncEntity, canWriteEntity } from '../src/policy.js'

test('management requires appointment, supports denial and does not confer clinical or transaction authority', () => {
  const auth = {roles:['general_manager']}
  assert.ok(canOversee(auth))
  assert.equal(canOversee({...auth,permDenies:['operations.review']}),false)
  assert.equal(canOversee({roles:['branch_manager'],permGrants:['operations.review']}),false)
  for (const entity of ['staff','payments','refunds','sales','visits','patients','prescriptions','staff_roles']) {
    assert.equal(canReadSyncEntity(entity,auth),false)
    assert.equal(canWriteEntity({...auth,entity,operation:'create'}),false)
  }
})

test('operations response retains branches and references and omits patient and credential fields',async () => {
  const data = await oversight(async entity => ['east','west'].map(branchId=>({
    branchId,id:entity+branchId,patientName:'PRIVATE',clinical:{note:'PRIVATE'},pinHash:'PRIVATE',
    charges:[{label:'PRIVATE',type:'consultation',unitPrice:500}],methods:[{method:'transfer',amount:500,account:'PRIVATE'}],
    receiptNo:'A-1',providerReference:'REF-1',
  })))
  assert.equal(data.payments.length,2)
  assert.equal(data.payments[1].providerReference,'REF-1')
  assert.equal(data.visits[0].charges[0].unitPrice,500)
  assert.equal(JSON.stringify(data).includes('PRIVATE'),false)
})
