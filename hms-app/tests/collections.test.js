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
