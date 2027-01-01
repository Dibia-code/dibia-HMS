import test from 'node:test'
import assert from 'node:assert/strict'
import {duties,directReferral,referralLink,stationLabel} from '../src/components/shell/duties.js'
import {taskAccess} from '../src/features/departments/taskAccess.js'
import {signSvg} from '../src/features/stations/sign.js'
import {places} from '../src/features/stations/links.js'

test('routine links never add rights, including for a worker with two roles',()=>{
  const items=['dashboard','queue','reception','doctor','mortuary','pos','inventory','settings'].map(to=>({to}))
  const nav=roles=>duties([{items}],roles)
  const routes=links=>links.map(i=>i.to)
  const clinician=nav(['doctor'])
  assert.deepEqual(routes(clinician.preferred),['doctor','queue'])
  assert.deepEqual(routes(nav(['doctor','receptionist']).preferred),['doctor','queue','reception'])
  assert.deepEqual(routes(nav(['pharmacy_cashier']).preferred),['pos'])
  for(const roles of [['doctor'],['nurse'],['pharmacist'],['facility_admin'],['receptionist'],['custom']]){
    const {primary,secondary}=nav(roles)
    assert.deepEqual([...primary,...secondary].map(i=>i.to).sort(),routes(items).sort())
  }
})
test('task directory follows branch roles, denials and administrator review access',()=>{
  const user={roles:['receptionist']}
  assert.deepEqual(Array.from({length:13},(_,i)=>27+i).filter(i=>taskAccess(i,user)),[34,38])
  assert.equal(taskAccess(30,{roles:['laboratory_technician']}),true)
  assert.equal(taskAccess(30,{roles:['doctor'],permDenies:['clinical.workspace']}),false)
  assert.equal(taskAccess(30,{roles:['facility_admin']}),true)
  assert.equal(taskAccess(30,{roles:['facility_admin'],permDenies:['settings.manage']}),false)
  assert.equal(taskAccess(38,{...user,permDenies:['department.read']}),false)
  assert.equal(referralLink(user),false)
  assert.equal(directReferral({roles:['doctor']}),true)
  assert.equal(referralLink({roles:['pharmacist'],permDenies:['referrals.read']}),false)
})
test('default station follows active work and dashboard role',()=>{
  assert.equal(stationLabel('dashboard',['doctor']),'Consultation')
  assert.equal(stationLabel('dashboard',['laboratory_technician']),'Laboratory')
  assert.equal(stationLabel('nursing',['doctor','nurse']),'Nursing')
  assert.equal(stationLabel('ward-rounds',['doctor']),'Ward')
})
test('A4 signs preserve helpful emergency and staff guidance and reject markup',()=>{
  const poster=(place,desk='1')=>signSvg('https://example.test',place,desk,'')
  for(const place of [...places,'Bed']){
    assert.match(poster(place),/width="210mm" height="297mm"/)
    assert.match(poster(place),/DEMO ONLY/)
  }
  assert.match(poster('Emergency'),/Do not wait/)
  assert.match(poster('Bed'),/Staff only/)
  assert.equal(poster('Reception','<script>'),'')
})
