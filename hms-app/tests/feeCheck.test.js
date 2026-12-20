import test from 'node:test'
import assert from 'node:assert/strict'
import {consultationCharges} from '../src/lib/consultation.js'
import {computeBill} from '../src/lib/billing.js'
test('unassigned consultation cannot create a silent zero bill',()=>{
 assert.throws(()=>consultationCharges([],{},0),/department/)
 const charges=consultationCharges([],{department:'General outpatient'},3000)
 assert.equal(computeBill({charges},{levy:{enabled:true,amount:500,showOnBill:true},vat:{enabled:false}}).total,3500)
})
import {missingConsultationFees} from '../src/lib/consultation.js'
test('Lagos day audit includes missing consultations but excludes direct services',()=>{
 const visit={openedAt:'2026-12-18T23:15:00Z'}
 assert.deepEqual(missingConsultationFees([visit,{...visit,labOnly:true},{...visit,pharmacyOnly:true},{openedAt:'2026-12-18T22:59:00Z'}],new Date('2026-12-19T09:00:00Z')),[visit])
})
