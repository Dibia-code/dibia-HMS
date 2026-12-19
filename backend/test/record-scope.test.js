import test from 'node:test'
import assert from 'node:assert/strict'
import {canReadRecord,canWriteEntity,hasPermission} from '../src/policy.js'
import {ROLE} from '../../hms-app/src/auth/roles.js'

for(const role of Object.values(ROLE)){
  test(role+' cannot cross tenant or rewrite audit records',()=>{
    const auth={tenantId:'training-a',roles:[role],branchId:'clinic'}
    for(const key of ['hospitalId','hospital_id','tenantId','tenant_id']){
      const row={id:'sample',branchId:'clinic',[key]:'training-b'}
      assert.equal(canReadRecord('patients',auth,row),false)
      assert.equal(canReadRecord('products',auth,row),false)
    }
    assert.equal(canWriteEntity({...auth,entity:'audit_log',operation:'update'}),false)
    assert.equal(hasPermission({...auth,permission:'billing.collect',denies:['billing.collect']}),false)
  })
}
test('doctor can still read a same-hospital patient',()=>{
 assert.ok(canReadRecord('patients',{tenantId:'training',roles:['doctor']},{hospitalId:'training'}))
})
