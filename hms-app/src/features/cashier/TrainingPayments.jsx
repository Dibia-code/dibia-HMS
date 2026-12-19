import { useState } from 'react'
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
    {['success','duplicate','underpaid','expired','reversed'].map(key=>
      <Button key={key} variant="quiet" onClick={()=>run(key)}>TEST {key}</Button>)}
    <p role="status">TEST {result}</p>
  </Card>
}
