import { useId } from 'react'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { Input } from './ui/Field'

// Suggestions are labels only. They never grant access or prove who signed.
export default function StaffName(props) {
  const repo = useRepo()
  const list = useId()
  const { data } = useLiveQuery(() => repo.list('staff'), [repo])
  return <>
    <Input {...props} list={list} autoComplete="off" />
    <datalist id={list}>
      {(data || []).filter(s => s.active !== false && !s.deleted && s.name &&
        (!s.hospitalId || s.hospitalId === repo.hospitalId)).map(s =>
        <option key={s.id} value={s.name}>{s.profession || s.title}</option>)}
    </datalist>
  </>
}
