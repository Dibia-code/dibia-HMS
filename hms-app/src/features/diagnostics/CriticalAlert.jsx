import {useEffect,useState} from 'react'
import {criticalStatus} from '@/lib/labForms'

export default function CriticalAlert({order}) {
  const [now,setNow]=useState(Date.now)
  const status=criticalStatus(order,now)
  const pending=!!status && !status.acknowledged && !status.overdue
  useEffect(()=>{
    if(!pending)return
    const timer=setInterval(()=>setNow(Date.now()),10000)
    return ()=>clearInterval(timer)
  },[pending])
  if(!status)return null
  return <strong role="alert" style={{color:'var(--danger, #ad1827)'}}>
    CRITICAL · {status.names.join(', ')} · {status.acknowledged ? 'Acknowledged' :
    status.overdue ? 'Escalate now to duty consultant and ward lead' : 'Notify the responsible clinician immediately'}
  </strong>
}
