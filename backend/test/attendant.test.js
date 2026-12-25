import test from 'node:test'
import assert from 'node:assert/strict'
import {canReadSyncEntity,hasPermission} from '../src/shared/policy.js'
import mod from '../src/departments/d28.js'
test('attendants have custody duties without general patient, approval or money access',()=>{
 const roles=['mortuary_attendant']
 for(const entity of ['patients','visits','payments','diagnostic_orders','staff']) assert.equal(canReadSyncEntity(entity,{roles}),false)
 for(const permission of ['settings.manage','billing.view','patients.manage']) assert.equal(hasPermission({roles,permission}),false)
 const actions=mod.steps.filter(s=>s.roles.includes(roles[0])).map(s=>s.title)
 assert.deepEqual(actions,['Receive','Move','Place hold','Check release','Release','Return for review'])
})
