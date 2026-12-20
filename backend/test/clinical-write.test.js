import test from 'node:test'
import assert from 'node:assert/strict'
import {clinicalWriteAllowed} from '../src/clinical-write.js'
const visit={route:{doctorId:'dr'},status:'waiting'}
const triage={authorId:'rn',vitals:{bloodPressure:'110/70',pulse:'90',temperature:'37'}}
const nurse={id:'rn',roles:['nurse']}
const doctor={id:'dr',roles:['doctor']}
const next={...visit,vitals:triage.vitals,clinical:{revision:1,triage}}
test('only nurse can add own triage, never consultation or altered patient history',()=>{
 assert.ok(clinicalWriteAllowed(visit,next,nurse))
 for(const role of ['receptionist','doctor','laboratory_technician','cashier'])assert.equal(clinicalWriteAllowed(visit,next,{...nurse,roles:[role]}),false)
 assert.equal(clinicalWriteAllowed(visit,{...next,clinical:{...next.clinical,consultation:{authorId:'rn'}}},nurse),false)
 assert.equal(clinicalWriteAllowed(next,next,nurse),false)
})
test('preserve signed notes and reject stale or misassigned consultation',()=>{
 const signed={...next,clinical:{...next.clinical,revision:2,consultation:{authorId:'dr',fields:{plan:'Review'}}}}
 assert.ok(clinicalWriteAllowed(next,signed,doctor))
 assert.equal(clinicalWriteAllowed(next,signed,{...doctor,id:'other'}),false)
 assert.equal(clinicalWriteAllowed(signed,{...signed,clinical:{...signed.clinical,revision:3,consultation:null}},doctor),false)
})
test('nurse may acknowledge an existing signed ward round once without changing it',()=>{
 const prior={...visit,clinical:{revision:1,rounds:[{id:'r',authorId:'dr'}]}}
 const ack={...prior,clinical:{...prior.clinical,revision:2,acknowledgements:{r:{authorId:'rn'}}}}
 assert.ok(clinicalWriteAllowed(prior,ack,nurse))
 assert.equal(clinicalWriteAllowed(prior,ack,doctor),false)
})
