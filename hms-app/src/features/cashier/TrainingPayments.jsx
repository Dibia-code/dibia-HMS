import { useState, useEffect } from 'react'
import { useSyncEngine } from '@/data/RepositoryContext'
import { Button, Card } from '@/components'
import { naira } from '@/lib/format'

export default function TrainingPayments() {
  const {remote}=useSyncEngine()
  const [result,setResult]=useState('')
  async function run(scenario) {
    setResult('Checking…')
    try {
      const response=await remote.request('/api/staging/payments',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({amount:300000,scenario})
      })
      if(!response.ok) throw Error()
      const data=await response.json()
      if(data.redirect && new URL(data.redirect).origin==='https://checkout.paystack.com') {
        window.location.assign(data.redirect)
        return
      }
      setResult(data.status+' · '+naira(data.balance/100)+' · '+data.credits+' credits · '+data.verifyCalls+' verifications')
    } catch {setResult('Unable to verify. No payment recorded.')}
  }
  return <Card className="mb-3">
    <strong>TEST · ₦3,000 sample transfer</strong>
    <p>Practice only. This does not settle a patient bill.</p>
    {['success','duplicate','underpaid','expired','reversed','overpaid','late','refunded'].map(key=>
      <Button key={key} variant="quiet" onClick={()=>run(key)}>TEST {key}</Button>)}
    <p role="status">TEST {result}</p>
  </Card>
}

export function TrainingTransfer({visitId}) {
  const engine=useSyncEngine()
  const [bill,setBill]=useState(null)
  const [message,setMessage]=useState('')
  const [busy,setBusy]=useState(false)
  async function check(scenario,reference=bill?.reference) {
    setBusy(true)
    try {
      const response=await engine.remote.request('/api/staging/transfers',{
        method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({visitId,reference,scenario})
      })
      if(!response.ok) return setMessage('Check the synced bill and simulator settings.')
      const state=await response.json()
      setBill(state)
      setMessage('')
      if(state.receipt) await engine.drain()
    } catch { setMessage('Awaiting confirmation') }
    finally {setBusy(false)}
  }
  useEffect(()=>{
    if(message!=='Awaiting confirmation') return
    const retry=()=>check()
    window.addEventListener('online',retry)
    const timer=setTimeout(retry,15000)
    return ()=>{window.removeEventListener('online',retry);clearTimeout(timer)}
  },[message,bill,busy])
  return <Card className="mb-3">
    <strong>TEST · Simulated bank transfer</strong>
    {!bill && <Button disabled={busy} onClick={()=>check()}>Create TEST account for this bill</Button>}
    {bill && <>
      <p>TEST SMS preview · {bill.account} · {naira(bill.amount/100)} · expires {new Date(bill.expires).toLocaleTimeString('en-NG',{timeZone:'Africa/Lagos'})} WAT</p>
      <p>TEST · {bill.receipt?'Paid · '+bill.receipt:bill.status} · {bill.settled?'Settled':'Not settled'}</p>
      {bill.status==='pending' ? ['success','duplicate','underpaid','overpaid','late','expired','refunded','reversed'].map(s=>
        <Button key={s} disabled={busy} onClick={()=>check(s)}>TEST {s}</Button>) :
        !bill.receipt && <Button disabled={busy} onClick={()=>check(undefined,null)}>New TEST account</Button>}
    </>}
    <p role="status">TEST {message}</p>
  </Card>
}
