import {test} from 'node:test'
import assert from 'node:assert/strict'
import {workspaceReader} from '../src/auth/workspaceReader.js'
import {canReadRecord} from '../../backend/src/shared/policy.js'

const session = {hospitalId:'H1', branchId:'B1', userId:'L1', roles:['laboratory_technician']}
const row = {hospitalId:'H1', branchId:'B1'}
test('local laboratory reader can see same hospital orders, patients and staff', () => {
  for (const entity of ['diagnostic_orders','patients','staff']) {
    assert.equal(canReadRecord(entity, workspaceReader(session), row), true)
    assert.equal(canReadRecord(entity, workspaceReader(session), {...row,hospitalId:'H2'}), false)
  }
})
test('branch, explicit clinical denial and mismatched tenant still prevent order access', () => {
  const read = (auth, record) => canReadRecord('diagnostic_orders',workspaceReader(auth),record)
  assert.equal(read(session, {...row,branchId:'B2'}), false)
  assert.equal(read({...session,permDenies:['clinical.workspace']},row),false)
  assert.equal(read({...session,roles:['facility_admin']},{...row,tenantId:'H2'}),false)
  assert.equal(read({...session,hospitalId:undefined},row),false)
})
