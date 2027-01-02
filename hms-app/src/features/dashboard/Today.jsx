import {Link} from 'react-router-dom'
import {useRepo} from '@/data/RepositoryContext'
import {useHospital} from '@/hooks/useHospital'
import {useLiveQuery} from '@/hooks/useLiveQuery'
import {canReviewVisit} from '@/lib/consultation'
import {routingDepartments} from '@/lib/hospital'
import {Card, CardHead, StatCard, StatRow} from '@/components'
import {relativeTime} from '@/lib/format'

export function ConsultationsToday({user}){
  const repo=useRepo()
  const {config}=useHospital()
  const {data:staff}=useLiveQuery(()=>repo.list('staff'),[repo])
  const {data:visits}=useLiveQuery(()=>repo.list('visits'),[repo])
  if(!staff||!visits)return null
  const clinician={id:staff.find(s=>s.authUserId===user.userId)?.id||user.userId,name:user.name}
  const departments=routingDepartments(config)
  const pending=visits.filter(v=>v.type!=='inpatient'&&!v.clinical?.consultation&&
    ['waiting','with_doctor'].includes(v.status)&&canReviewVisit(v,clinician,departments))
    .sort((a,b)=>Boolean(b.route?.emergency)-Boolean(a.route?.emergency)||
      Boolean(b.clinical?.triage)-Boolean(a.clinical?.triage)||new Date(a.openedAt)-new Date(b.openedAt))
  const path='/'+user.hospitalSlug+'/doctor'
  return <Card className="mt-3">
    <CardHead title={`Open consultations · ${pending.length}`}/>
    {pending.length===0&&<p className="text-muted">No open consultations in your worklist.</p>}
    {pending.slice(0,5).map(v=><Link key={v.id} className="row-line dash-link" to={path} state={{resume:v.id}}>
      <span className="grow"><b>{v.patientName||v.visitNo}</b>
        <span className="r-sub">{v.route?.emergency?'Emergency · ':''}{v.visitNo} · {relativeTime(v.openedAt)}</span></span>
      <strong>{v.clinical?.draft?'Resume':'Open'}</strong>
    </Link>)}
    {pending.length>5&&<Link to={path}>View all consultations</Link>}
  </Card>
}

export function LabToday({user}){
  const repo=useRepo()
  const {data:orders}=useLiveQuery(()=>repo.list('diagnostic_orders'),[repo])
  const {data:visits}=useLiveQuery(()=>repo.list('visits'),[repo])
  if(!orders||!visits)return null
  const pending=orders.filter(o=>!['released','cancelled'].includes(o.status))
  const assigned=new Set(orders.map(o=>o.visitId))
  const walkIns=visits.filter(v=>v.labOnly&&v.sentFromReception&&v.status!=='closed'&&!assigned.has(v.id))
  const to='/'+user.hospitalSlug+'/diagnostics'
  return <StatRow cols={3}>
    <StatCard to={to} label="Open requests" value={pending.length}/>
    <StatCard to={to} label="Urgent requests" value={pending.filter(o=>o.urgency==='urgent').length}/>
    <StatCard to={to} label="Walk-ins from Reception" value={walkIns.length}/>
  </StatRow>
}
