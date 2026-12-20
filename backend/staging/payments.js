import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'

export function providerMode(env) {
  if (env.DIBIA_STAGE !== 'staging') throw Error('Staging only')
  if (!env.PAYSTACK_SECRET_KEY) return 'simulator'
  if (!env.PAYSTACK_SECRET_KEY.startsWith('sk_test_')) throw Error('Only test credentials allowed')
  return 'paystack-test'
}
const sign = (body,key) => createHmac('sha512',key).update(body).digest()
export async function receive(raw,signature,key,verify,order) {
  if (!/^[a-f0-9]{128}$/i.test(signature) ||
      !timingSafeEqual(sign(raw,key),Buffer.from(signature,'hex'))) throw Error('Invalid signature')
  const {data,event}=JSON.parse(raw)
  if (data.reference!==order.reference) throw Error('Unknown reference')
  const checked=await verify(order.reference)
  if (checked.reference!==order.reference || checked.currency!=='NGN' ||
      !Number.isSafeInteger(checked.amount) || checked.amount < 0) throw Error('Verification mismatch')
  if (['refunded','reversed'].includes(order.status)) return
  if (['refunded','reversed'].includes(checked.status)) {
    order.balance=0
    order.status=checked.status
    return
  }
  if (order.status==='success') return
  if (Date.now()>=order.expires || checked.status==='expired') order.status='expired'
  else if (event!=='charge.success' || checked.status!=='success') order.status='pending'
  else if (checked.amount!==order.amount) order.status=checked.amount<order.amount?'underpaid':'overpaid'
  else {
    order.credits++
    order.balance=order.amount
    order.status='success'
  }
}
export async function simulate(amount,scenario,key,reference='TEST-'+randomUUID()) {
  if (!Number.isSafeInteger(amount) || amount<2 || !['success','duplicate','underpaid','expired','reversed','refunded','overpaid','late'].includes(scenario)) throw Error('Invalid TEST scenario')
  const order={reference, amount, balance:0, credits:0, verifyCalls:0, expires:Date.now()+(['expired','late'].includes(scenario)?-1:900000)}
  const transaction={reference,amount:scenario==='underpaid'?amount-1:scenario==='overpaid'?amount+1:amount,currency:'NGN',status:'success'}
  const verify=async ref=>{
    order.verifyCalls++
    if(ref!==reference) throw Error('Unknown reference')
    return {...transaction}
  }
  const send=async event=>{
    const raw=Buffer.from(JSON.stringify({event,data:{reference}}))
    await receive(raw,sign(raw,key).toString('hex'),key,verify,order)
  }
  await send('charge.success')
  if(scenario==='duplicate') await send('charge.success')
  if(['reversed','refunded'].includes(scenario)) {
    transaction.status=scenario
    await send('charge.reversed')
  }
  if(scenario==='late' && order.status==='expired') order.status='late'
  return order
}

export async function verifyTest(reference,key,request=fetch) {
  if(!key.startsWith('sk_test_') || !/^TEST-[a-zA-Z0-9-]+$/.test(reference)) throw Error('Invalid test transaction')
  const response=await request('https://api.paystack.co/transaction/verify/'+encodeURIComponent(reference),{
    headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(8000)
  })
  const payload=await response.json()
  if(!response.ok || !payload.status || payload.data.domain!=='test') throw Error('Verification failed')
  return payload.data
}
