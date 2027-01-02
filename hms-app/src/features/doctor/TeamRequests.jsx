import {useState} from 'react'
import {Link} from 'react-router-dom'
import {useAuth} from '@/auth/AuthContext'
import {useRepo} from '@/data/RepositoryContext'
import {useLiveQuery} from '@/hooks/useLiveQuery'
import {useHospital} from '@/hooks/useHospital'
import {hmsDemoModeEnabled} from '@/lib/runtimeMode'
import {Button,Modal,Card,CardHead,useToast} from '@/components'
import {targets,recipients,kinds,components,createRequest} from './teamRequests'
import './teamRequests.css'

function summary(r){
  return r.kind==='Blood bank'?`${r.units} × ${r.component}`:`${r.kind} · ${r.team} · ${r.recipientName}`
}
export function RequestPanel({visit,clinical,save,disabled,ready}){
  const {user}=useAuth()
  const {config}=useHospital()
  const repo=useRepo()
  const {data:staff}=useLiveQuery(()=>repo.list('staff'),[repo])
  const {data:roles}=useLiveQuery(()=>repo.list('staff_roles'),[repo])
  const [kind,set]=useState('')
  const [index,select]=useState('')
  const [error,say]=useState('')
  const options=targets(config.departments||[])
  const dept=options[index]
  const doctors=(staff||[]).filter(d=>d.branchId===user.branchId&&roles?.some(r=>r.staffId===d.id&&r.role==='doctor'))
  const available=recipients(doctors,dept,user.userId)
  const blood=kind==='Blood bank'
  const requests=clinical.teamRequests||[]
  async function send(e){
    e.preventDefault()
    const values=Object.fromEntries(new FormData(e.currentTarget))
    const receiver=available.find(d=>d.id===values.doctor)
    if(!blood&&!receiver)return say('Choose a receiving doctor.')
    if(!ready())return say('Complete the reason and working diagnosis in the chart first.')
    const input={kind,reason:values.reason,urgency:values.urgency,...(blood?
      {units:Number(values.units),component:values.component}:
      {departmentId:dept.id,unitId:dept.unit?.id||'',team:[dept.name,dept.unit?.name].filter(Boolean).join(' / '),
       recipient:receiver.id,recipientName:receiver.name,fromDoctor:visit.route?.doctorId||null,fromDepartment:visit.route?.departmentId,fromUnit:visit.route?.unitId})}
    try{createRequest(requests,input,{authorId:user.userId})}catch(err){say(err.message);return}
    const ok=await save('clinical.team_requested',(current,entry)=>({teamRequests:createRequest(current.teamRequests||[],input,entry)}),'Sample request sent. Check for a response.')
    if(ok)set('')
    else say('Could not send yet. Check the chart and saved draft before retrying.')
  }
  return <section className="team-requests">
    {visit.status!=='closed'&&<div className="row wrap">{kinds.map(k=><Button key={k} disabled={disabled} variant="secondary" onClick={()=>{set(k);select('');say('')}}>{k==='Blood bank'?'Request blood':k}</Button>)}</div>}
    {(clinical.previousDrafts||[]).map(d=><details key={d.id}><summary>Unsigned handover note · {d.author}</summary>{Object.entries(d.fields||{}).map(([key,v])=><p key={key}>{key} · {String(v)}</p>)}</details>)}
    {requests.map(r=><p key={r.id}><b>{summary(r)}</b> · {r.urgency} · {r.status} {r.by&&'by '+r.by} {r.reply}{r.updates?.map(u=><span key={u.at}><br/>{u.by} · {u.text}</span>)}</p>)}
    {kind&&<Modal title={blood?'Request blood':kind} onClose={()=>set('')}>
      <form className="request-form" onSubmit={send}>
        <strong>{visit.patientName} · {visit.visitNo}</strong>
        {blood?<><label>Component<select name="component" required defaultValue=""><option value="">Choose component</option>{components.map(c=><option key={c}>{c}</option>)}</select></label>
          <label>Units<input required type="number" name="units" min="1" max="99" step="1"/></label>
          <p>Request only. The blood bank must review compatibility and issue separately.</p></>:
          <><label>Department or unit<select value={index} required onChange={e=>select(e.target.value)}><option value="">Choose team</option>
            {options.map((d,i)=><option key={i} value={i}>{[d.name,d.unit?.name].filter(Boolean).join(' / ')}</option>)}</select></label>
          <label>Receiving doctor<select name="doctor" required key={index} defaultValue={available.length===1?available[0].id:''}><option value="">Choose doctor</option>{available.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
          {dept&&!available.length&&<p>No other eligible doctor for this team.</p>}
          <p>{kind==='Hand over'?'You remain responsible until the receiving doctor accepts.':kind==='Consult'?'Ask for advice. Your team keeps the case.':'Invite the team to contribute while you stay responsible.'}</p></>}
        <label>Urgency<select required name="urgency" defaultValue=""><option value="">Choose urgency</option><option>Routine</option><option>Urgent</option></select></label>
        <label>{blood?'Indication':'Clinical summary and question'}<textarea name="reason" maxLength={1000} required/></label>
        <small>Fictional demo only. Urgent care requires direct contact.</small>
        {error&&<p role="alert">{error}</p>}
        <Button type="submit" variant="primary" disabled={disabled}>Send request</Button>
      </form>
    </Modal>}
  </section>
}

export function RequestsInbox({blood=false}){
  const {user}=useAuth()
  const repo=useRepo()
  const {data:visits,reload}=useLiveQuery(()=>repo.list('visits'),[repo])
  const toast=useToast()
  const [busy,wait]=useState(false)
  if(!hmsDemoModeEnabled()||user.hospitalId!=='hosp_demo'||!user.roles.includes(blood?'laboratory_technician':'doctor')||user.permDenies?.includes('clinical.workspace'))return null
  const rows=(visits||[]).filter(v=>!v.deleted&&v.status!=='closed'&&v.branchId===user.branchId).flatMap(v=>
    (v.clinical?.teamRequests||[]).filter(r=>(blood?r.kind==='Blood bank':r.recipient===user.userId)&&
      (r.status==='Pending'||(blood&&r.status==='Acknowledged')||(r.kind==='Co-manage'&&r.status==='Accepted'))).map(r=>({v,r})))
    .sort((a,b)=>Number(b.r.urgency==='Urgent')-Number(a.r.urgency==='Urgent'))
  if(!rows.length)return null
  async function answer(e,v,r){
    e.preventDefault()
    const form=e.currentTarget
    const data=new FormData(form)
    wait(true)
    try{
      await repo.respondDemoRequest(v.id,v.clinical.revision,r.id,user.userId,e.nativeEvent.submitter.value,data.get('reply'))
      form.reset()
      toast.success('Response saved to the sample chart.')
      reload()
    }catch(err){toast.error(err.message)}finally{wait(false)}
  }
  return <Card className="mb-3"><CardHead title={blood?'Blood requests':'Requests from other teams'}/>
    {rows.map(({v,r})=><form className="request-form" key={r.id} onSubmit={e=>answer(e,v,r)}>
      <strong>{r.urgency} · {v.patientName} · {v.visitNo}</strong><span>{summary(r)} · from {r.author}</span>
      <p>{r.reason}</p>
      {r.status==='Acknowledged'?<p>Acknowledged by {r.by} · {r.reply} · Check compatibility and issue separately.</p>:r.status==='Accepted'?<>
        <p>Co-managing · {r.reply}</p>{r.updates?.map(u=><p key={u.at}>{u.by} · {u.text}</p>)}
        <label>Progress note<textarea name="reply" maxLength={1000} required/></label>
        <button className="btn btn-primary" disabled={busy} value="Update">Add note</button>
      </>:<>
      <label>Response<textarea name="reply" maxLength={1000}/></label>
      <div className="row wrap"><button className="btn btn-primary" disabled={busy} value="Accept">{blood?'Acknowledge request':r.kind==='Consult'?'Send advice':'Accept '+r.kind.toLowerCase()}</button>
        <button className="btn btn-quiet" disabled={busy} value="Decline">Decline with reason</button></div></>}
      {blood&&<Link to={`/${user.hospitalSlug}/departments?desk=27`}>Open Blood bank</Link>}
    </form>)}
  </Card>
}
