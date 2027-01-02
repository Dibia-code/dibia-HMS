import {createPortal} from 'react-dom'
import {useEffect,useState} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '@/auth/AuthContext'
import {useSyncEngine} from '@/data/RepositoryContext'
import {hmsDemoModeEnabled} from '@/lib/runtimeMode'
import {Modal,Button} from '@/components'
import {taskAccess} from '@/features/departments/taskAccess'
import {demoClock,myShift,operation,rotaKey} from './attendance'

async function shifts(remote,body){
  if(!remote?.configured)throw Error('Reconnect to check attendance.')
  const r=await remote.request(remote.baseUrl+'/departments/34',{method:body?'POST':'GET',cache:'no-store',credentials:'include',
    headers:{'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(10000)})
  const data=await r.json()
  if(!r.ok||!data.canRead||!data.enabled)throw Error(data.message||'Attendance unavailable.')
  return data.records
}
const readDemo=()=>JSON.parse(localStorage.getItem(rotaKey)||'[]')
function ShiftChoice({user,onClose,leave}){
  const {remote}=useSyncEngine()
  const demo=hmsDemoModeEnabled()
  const [row,set]=useState(null)
  const [busy,wait]=useState(false)
  const [message,say]=useState('Checking attendance…')
  const eligible=taskAccess(34,user)&&!user.permDenies?.includes('department.write')
  useEffect(()=>{
    let active=true
    async function load(){
      if(!eligible){say('Attendance is unavailable for this account.');return}
      try{
        const current=myShift(demo?readDemo():await shifts(remote),user,Date.now())
        if(!active)return
        set(current)
        say(current?current.data.unit+' · '+current.data.date+' · '+current.data.start+' – '+current.data.end:'No single active or scheduled shift found. Check your rota if you expected one.')
      }catch(e){if(active)say(e.message)}
    }
    load()
    return ()=>{active=false}
  },[remote,user,eligible,demo])
  async function record(startPractice=false){
    if(busy)return
    wait(true)
    try{
      let updated
      let target=row
      if(demo){
        const records=readDemo()
        if(startPractice){
          if(myShift(records,user,Date.now()))throw Error('Reopen attendance to check your shift.')
          target={ref:'P-'+crypto.randomUUID().toUpperCase(),status:'scheduled',version:1,history:[],
            data:{staffId:user.userId,unit:'Practice',date:new Date(Date.now()+3600000).toISOString().slice(0,10),start:'00:00',end:'23:59',duty:'Demo'}}
          records.push(target)
        }
        updated=demoClock(records,target,user,Date.now())
        localStorage.setItem(rotaKey,JSON.stringify(updated))
      }else updated=await shifts(remote,operation(target))
      const saved=updated.find(r=>r.ref===target.ref&&r.data.staffId===user.userId)
      if(target.status==='present'&&saved?.status==='complete'){await leave();return}
      if(target.status==='scheduled'&&saved?.status==='present'){set(saved);say('Clocked in. You can close this window.');return}
      throw Error('Check your attendance record before leaving.')
    }catch(e){say('Attendance change unconfirmed. '+e.message)}
    finally{wait(false)}
  }
  return <Modal title="Switch staff or end shift" onClose={()=>!busy&&onClose()}>
    <p>Save unfinished work and hand over outstanding tasks first.</p>
    <p role="status">{message}</p>
    <div className="row wrap mt-2">
      {row&&<Button variant="primary" disabled={busy} onClick={()=>record()}>{row.status==='present'?'Clock out & switch staff':'Clock in for my shift'}</Button>}
      {demo&&eligible&&!row&&message.startsWith('No single')&&<Button disabled={busy} onClick={()=>record(true)}>Start practice shift</Button>}
      <Button variant="secondary" disabled={busy} onClick={()=>leave()}>Switch only · keep attendance unchanged</Button>
      {eligible&&!busy&&<Link to={`/${user.hospitalSlug}/departments?desk=34`} onClick={onClose}>Check attendance</Link>}
    </div>
  </Modal>
}
export function Handover(){
  const {user,switchStaff}=useAuth()
  const [open,set]=useState(false)
  return <><button type="button" className="staff-handover" onClick={()=>set(true)}>Switch staff / end shift</button>
    {open&&createPortal(<ShiftChoice key={user.userId} user={user} onClose={()=>set(false)} leave={switchStaff}/>,document.body)}</>
}
