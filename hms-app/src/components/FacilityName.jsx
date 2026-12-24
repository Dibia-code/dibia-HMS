import {useId} from 'react'
import {useRepo} from '@/data/RepositoryContext'
import {useLiveQuery} from '@/hooks/useLiveQuery'
import {Input} from './ui/Field'
import {referralNames} from '@/lib/referrals'

export default function FacilityName(props) {
  const repo = useRepo()
  const id = useId()
  const {data} = useLiveQuery(async () => {
    const sources = await Promise.all(['visits','diagnostic_orders'].map(entity=>repo.list(entity)))
    return referralNames(sources.flat(), repo.hospitalId, repo.branchId)
  }, [repo])
  return <>
    <Input placeholder="Search past referrals or type a facility" {...props} list={id} autoComplete="off" />
    <datalist id={id}>{(data || []).map(name=><option key={name} value={name} />)}</datalist>
  </>
}
