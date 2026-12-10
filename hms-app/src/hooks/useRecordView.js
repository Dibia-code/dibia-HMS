import { useEffect, useRef } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'

// Logs that the signed-in staff member opened a record (patient record,
// consultation, prescription, bill, lab report). Pass null until the record
// has loaded. Repeat opens by the same person within 10 minutes count once.
export function useRecordView(view) {
  const repo = useRepo()
  const { user } = useAuth()
  const latest = useRef(view)
  latest.current = view
  const key = view ? `${view.recordType}:${view.recordId}` : ''
  useEffect(() => {
    if (!key || !user?.userId) return
    repo.logRecordView({ ...latest.current, actor: user }).catch(() => {})
  }, [key, repo, user])
}
