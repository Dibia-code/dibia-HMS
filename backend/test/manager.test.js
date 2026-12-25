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

test('manager duties are independent, revocable and constrained by explicit denials', () => {
  const roles = ['general_manager']
  const write = (entity, grants, denies = [], assigned = roles) =>
    canWriteEntity({ entity, roles: assigned, operation: 'create', grants, denies })
  const auth = { roles, permGrants: ['manager.expenses'] }
  assert.ok(canReadSyncEntity('expenses', auth))
  assert.ok(write('expenses', auth.permGrants))
  for (const entity of ['staff', 'staff_roles', 'patients', 'visits', 'products', 'suppliers', 'audit_log', 'devices', 'payments', 'refunds', 'unknown']) {
    assert.equal(canReadSyncEntity(entity, auth), false, entity)
  }
  assert.equal(write('expenses', []), false)
  assert.equal(write('expenses', auth.permGrants, [], ['cashier']), false)
  for (const deny of ['expenses.manage', 'operations.review', 'manager.expenses']) {
    assert.equal(write('expenses', auth.permGrants, [deny]), false)
  }
  assert.ok(write('expenses', ['expenses.manage'], [], ['cashier']))
  assert.ok(canReadSyncEntity('products', {roles, permGrants:['manager.stock']}))
  assert.equal(write('products', ['manager.stock']), false)
  assert.ok(write('batches', ['manager.inventory']))
  assert.ok(write('purchase_orders', ['manager.purchasing']))
  assert.ok(canReadSyncEntity('audit_log', {roles, permGrants:['manager.audit']}))
})

test('temporary manager grants expire at the server boundary without extending separate rights', () => {
  const roles = ['general_manager']
  const write = grants => canWriteEntity({ roles, grants, entity:'expenses', operation:'create' })
  assert.equal(write(['manager.expenses@' + (Date.now()+3600000)]), true)
  for (const end of [Date.now(), Date.now()-1, '', 'invalid', '123@456']) {
    assert.equal(write(['manager.expenses@' + end]), false)
    assert.equal(write(['manager.expenses@' + end, 'expenses.manage']), true)
  }
  for (const entity of ['appointments','settings','payments','staff','surgeries']) {
    assert.equal(canWriteEntity({roles,entity,operation:'create', grants:['manager.appointments','manager.deposit','manager.capacity']}), false)
  }
})
