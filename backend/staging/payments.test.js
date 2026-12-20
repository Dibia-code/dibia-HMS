import test from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {simulate, receive, providerMode} from './payments.js'
const secret=randomBytes(32)
test('staging payment events verify amount, duplicates, expiry and reversals', async()=>{
 for(const scenario of ['success','duplicate','underpaid','expired','reversed','refunded','overpaid','late']){
  const result=await simulate(300000,scenario,secret)
  assert.equal(result.status,scenario==='duplicate'?'success':scenario)
  assert.equal(result.credits,['success','duplicate','reversed','refunded'].includes(scenario)?1:0)
  assert.equal(result.balance,['success','duplicate'].includes(scenario)?300000:0)
  assert.ok(result.verifyCalls>=1)
 }
})
test('reject forged events before verification and refuse live credentials',async()=>{
 await assert.rejects(receive(Buffer.from('{}'),'0'.repeat(128),secret,()=>assert.fail()),/signature/)
 assert.throws(()=>providerMode({DIBIA_STAGE:'production'}))
 assert.throws(()=>providerMode({DIBIA_STAGE:'staging',PAYSTACK_SECRET_KEY:'invalid'}))
})
test('test provider verifies on the server with the exact transaction reference',async()=>{
 const {verifyTest}=await import('./payments.js')
 const reference='TEST-111'
 const data=await verifyTest(reference,'sk_test_'+randomBytes(12).toString('hex'),async url=>{
  assert.equal(url,'https://api.paystack.co/transaction/verify/TEST-111')
  return {ok:true,json:async()=>({status:true,data:{reference,domain:'test'}})}
 })
 assert.equal(data.reference,reference)
})
