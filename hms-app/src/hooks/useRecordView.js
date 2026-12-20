import { useEffect, useRef } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'

// Logs that the signed-in staff member opened a record (patient record,
// consultation, prescription, bill, lab report). Each open is recorded.
export function useRecordView(view) {
  const repo = useRepo()
  const { user } = useAuth()
  const latest = useRef(view)
  latest.current = view
  const key = view ? `${view.recordType}:${view.recordId}` : ''
  useEffect(() => {
    if (!key || !user?.userId) return
    repo.logRecordView({ ...latest.current, actor: user }).catch(() => console.error('Record view audit could not be saved'))
  }, [key, repo, user])
}
