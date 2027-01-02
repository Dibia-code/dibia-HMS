import {Link,useLocation} from 'react-router-dom'
import {useRepo} from '@/data/RepositoryContext'
import {useLiveQuery} from '@/hooks/useLiveQuery'
export function Resume({user}){
  const repo=useRepo()
  const location=useLocation()
  const {data}=useLiveQuery(()=>repo.list('visits'),[repo,user.userId])
  const drafts=(data||[]).filter(v=>v.status!=='closed' && v.clinical?.[v.type==='inpatient'?'roundDraft':'draft']?.authorId===user.userId)
  if(!drafts.length)return null
  return <div className="station-tools">{drafts.map(v=><Link key={v.id} className="station-action"
    to={'/'+user.hospitalSlug+'/'+(v.type==='inpatient'?'ward-rounds':'doctor')}
    state={{resume:v.id,from:location.key}}>Resume · {v.visitNo||'draft'}</Link>)}</div>
}
