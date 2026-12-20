import test from 'node:test'
import assert from 'node:assert/strict'
import {canReadRecord,canWriteEntity} from '../src/policy.js'
import {nextDiagnostic} from '../src/module-write.js'
test('restrict diagnostic release, cross-branch work and theatre access',()=>{
 const auth={roles:['laboratory_technician'],branchId:'b',tenantId:'h'}
 assert.equal(canReadRecord('diagnostic_orders',auth,{hospitalId:'h',branchId:'a'}),false)
 assert.equal(canWriteEntity({...auth,operation:'create',entity:'surgeries'}),false)
 assert.equal(canWriteEntity({...auth,operation:'create',entity:'diagnostic_orders'}),true)
 const order={id:'o',revision:2,status:'signed',service:{kind:'specimen'},releases:[],history:[],report:{},signature:{by:'lead'}}
 const data={...order,revision:3,history:[{action:'release'}]}
 assert.throws(()=>nextDiagnostic(order,data,auth,{}))
 const saved=nextDiagnostic(order,data,{...auth,id:'lead',roles:['facility_admin']},{})
 assert.equal(saved.releases[0].releasedBy,'lead')
 assert.throws(()=>nextDiagnostic(saved,data,auth,{}))
})
