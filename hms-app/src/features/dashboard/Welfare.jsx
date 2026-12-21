import {useState} from 'react'
import {useRepo,useSyncEngine} from '@/data/RepositoryContext'
import {useLiveQuery} from '@/hooks/useLiveQuery'
import {useHospital} from '@/hooks/useHospital'
import {Button,Card,useToast} from '@/components'
import {settlement} from '@/lib/billing'
import {naira} from '@/lib/format'

export default function Welfare(){
  const repo=useRepo(),sync=useSyncEngine(),toast=useToast()
  const {config}=useHospital()
  const {data:visits}=useLiveQuery(()=>repo.list('visits'),[repo])
  const {data:payments}=useLiveQuery(()=>repo.list('payments'),[repo])
  const [number,setNumber]=useState('')
  const [amount,setAmount]=useState('')
  const [reason,setReason]=useState('')
  const [busy,setBusy]=useState(false)
  const visit=number.trim() && visits?.find(v=>v.visitNo===number.trim()&&!v.waiver&&v.status!=='closed')
  const due=visit&&payments?settlement(visit,payments.filter(p=>p.visitId===visit.id),config).balance:0
  const approve=async()=>{
    setBusy(true)
    try{
      const response=await sync.remote.request(sync.remote.baseUrl+'/visits/'+encodeURIComponent(visit.id)+'/waiver',{
        method:'POST',headers:{'Content-Type':'application/json'},credentials:'include',
        body:JSON.stringify({amount:Number(amount),reason,expected:due})})
      if(!response.ok)throw Error()
      setNumber('');setReason('');setAmount('')
      toast.success('Waiver approved. No money collected.')
      await sync.drain()
    }catch{toast.error('Check sync, authorisation, remaining balance and limit before retrying.')}
    finally{setBusy(false)}
  }
  return <Card>
    <h3>Social welfare · Approve a waiver</h3>
    <p>One approval per visit, up to {naira(config.waiverLimit)}. Requires a connection.</p>
    <label>Visit number <input value={number} disabled={busy} onChange={e=>{setNumber(e.target.value);setAmount('');setReason('')}}/></label>
    {visit&&due>0&&<>
      <p>{visit.dibiaId} · Balance {naira(due)}</p>
      <label>Amount (₦) <input type="number" step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label>
      <Button disabled={due>config.waiverLimit} onClick={()=>setAmount(String(due))}>Full balance</Button>
      <label>Reason without patient details <input maxLength={250} value={reason} onChange={e=>setReason(e.target.value)}/></label>
      <Button disabled={!sync.remote?.configured||busy||!(+amount>0)||+amount>Math.min(due,config.waiverLimit)||reason.trim().length<5} onClick={approve}>Approve {naira(+amount||0)}</Button>
    </>}
  </Card>
}
