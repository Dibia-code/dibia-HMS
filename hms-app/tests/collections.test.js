import test from 'node:test'
import assert from 'node:assert/strict'
import { receipts } from '../src/lib/collections.js'

test('WAT receipts exclude credit, HMO and pending amounts and retain both original links', () => {
  const createdAt = '2026-12-01T23:15:00Z'
  const p = {id:'a',receiptNo:'A',createdAt,methods:[{method:'cash',amount:10},{method:'hmo',amount:20}]}
  const sale = {id:'s',createdAt,status:'refunded',reference:'S',total:8,payment:'transfer'}
  const rows = receipts([p,{...p,id:'b',type:'pending'},{...p,id:'c',syncConflict:true},
    {id:'d',createdAt,type:'refund',reversal:true,refundOf:'a',methods:[{method:'pos',amount:4}]}],
    [sale,{...sale,id:'credit',payment:'credit'}],[{id:'r',saleId:'s',createdAt,amount:8}])
  assert.equal(rows.length,4)
  assert.equal(rows.reduce((n,r)=>n+r.amount,0),6)
  assert.ok(rows.every(r=>r.date==='2026-12-02'))
  assert.equal(rows.find(r=>r.action==='Reversal').original,'A')
  assert.equal(rows.find(r=>r.action==='Refund').original,'S')
})

test('patient checkout requires confirmation and a reference, without crediting a cashier', () => {
  const p = {id:'ps',channel:'patient_self_service',status:'completed',providerReference:'demo-ps',
    createdAt:'2026-12-14T12:00:00Z',methods:[{method:'transfer',amount:1500}],cashierId:'staff'}
  const rows = receipts([p,{...p,id:'missing',providerReference:null},{...p,id:'failed',status:'failed'},
    {...p,id:'pending',status:'pending'},{...p,id:'unconfirmed',methods:[{method:'transfer',amount:500,confirmed:false}]}])
  assert.equal(rows.length,1)
  assert.equal(rows[0].name,'Patient self-pay')
  assert.equal(rows[0].providerReference,'demo-ps')
  assert.equal(rows[0].cashier,'patient_self_service')
})

import {collectionSummary} from '../src/lib/collections.js'
test('dashboard day and reports period reconcile both branches and exclude unconfirmed money',()=>{
 const at='2026-12-19T04:00:00Z'
 const rows=receipts([{createdAt:at,branchId:'A',methods:[{method:'cash',amount:12440},{method:'transfer',amount:500,confirmed:false}]},{createdAt:at,branchId:'B',methods:[{method:'pos',amount:4940}]}],[{createdAt:at,branchId:'A',payment:'cash',status:'completed',total:1090}])
 assert.equal(collectionSummary(rows,{date:'2026-12-19'}).net,18470)
 for(const branch of ['','A','B']){
   assert.equal(collectionSummary(rows,{date:'2026-12-19',branch}).net,collectionSummary(rows,{since:Date.parse('2026-12-18T23:00:00Z'),branch}).net)
 }
 assert.equal(collectionSummary(rows,{branch:'A'}).net,13530)
})
