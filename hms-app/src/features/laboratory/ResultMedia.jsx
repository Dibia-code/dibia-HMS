import { useEffect, useId, useMemo, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { Button } from '@/components'
import { RESULT_MEDIA_ACCEPT, RESULT_MEDIA_MAX_FILES, resultMediaKind, fileSize } from '@/lib/resultMedia'
import './laboratory.css'

// Photos and videos attached to one investigation's result. The lab scientist
// can add and remove their own files; everyone else (the doctor) views them.
export default function ResultMedia({ visitId, orderId, editable = false }) {
  const { user } = useAuth()
  const repo = useRepo()
  const inputId = useId()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const { data } = useLiveQuery(() => repo.listByIndex('result_media', 'by_order', orderId), [repo, orderId])
  const media = useMemo(() => (data || []).filter((row) => row.visitId === visitId)
    .sort((a, b) => a.at.localeCompare(b.at)), [data, visitId])
  const urls = useMemo(() => new Map(media.map((row) => [row.id, URL.createObjectURL(row.blob)])), [media])
  useEffect(() => () => urls.forEach((url) => URL.revokeObjectURL(url)), [urls])

  async function add(event) {
    const files = [...event.target.files]
    event.target.value = ''
    setBusy(true)
    setError('')
    try {
      for (const file of files) await repo.addDemoResultMedia({ visitId, orderId, actorId: user.userId, file })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function remove(id) {
    setError('')
    try {
      await repo.removeDemoResultMedia({ id, actorId: user.userId })
    } catch (err) {
      setError(err.message)
    }
  }

  if (!editable && !media.length) return null
  return (
    <div className="result-media">
      <div className="result-media-head">
        <strong>Result photos and videos</strong>
        {editable && <span className="cell-sub">{media.length}/{RESULT_MEDIA_MAX_FILES} · photos up to 10 MB, videos up to 50 MB</span>}
      </div>
      {media.length > 0 && (
        <ul className="result-media-grid">
          {media.map((row) => (
            <li key={row.id}>
              {resultMediaKind(row.type) === 'video'
                ? <video src={urls.get(row.id)} controls preload="metadata" aria-label={row.name} />
                : <a href={urls.get(row.id)} target="_blank" rel="noreferrer"><img src={urls.get(row.id)} alt={row.name} /></a>}
              <div className="cell-sub">{row.name} · {fileSize(row.size)} · {row.author}</div>
              {editable && row.authorId === user.userId &&
                <Button size="sm" variant="quiet" onClick={() => remove(row.id)}>Remove</Button>}
            </li>
          ))}
        </ul>
      )}
      {editable && media.length < RESULT_MEDIA_MAX_FILES && (
        <label className="btn btn-ghost btn-sm result-media-add" htmlFor={inputId} aria-disabled={busy}>
          {busy ? 'Saving…' : 'Add photo or video'}
          <input id={inputId} type="file" accept={RESULT_MEDIA_ACCEPT} capture="environment" multiple hidden disabled={busy} onChange={add} />
        </label>
      )}
      {error && <p className="text-critical" role="alert">{error}</p>}
    </div>
  )
}
