import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useSyncEngine } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { Button, Card, CardHead, useToast } from '@/components'
import { formatDateTime } from '@/lib/format'

const demoKey = 'dibia.demo.managerBriefings'

export default function ManagerBriefing({write = false}) {
  const {user} = useAuth()
  const {remote} = useSyncEngine()
  const toast = useToast()
  const [note,setNote] = useState('')
  const [attention,setAttention] = useState(false)
  const [busy,setBusy] = useState(false)

  async function briefings(entry) {
    if (!remote.configured && user.hospitalId === 'hosp_demo') {
      const rows = JSON.parse(localStorage.getItem(demoKey) || '[]')
      if (!entry) return rows
      rows.unshift({...entry, author:user.name, id:crypto.randomUUID(), createdAt:new Date().toISOString()})
      localStorage.setItem(demoKey,JSON.stringify(rows.slice(0,10)))
      return
    }
    if (!remote.configured) throw new Error('Reconnect to read management notes.')
    const response = await remote.request(remote.baseUrl+'/operations/briefings',{
      method: entry ? 'POST' : 'GET', credentials:'include',
      headers:{'Content-Type':'application/json'}, body: JSON.stringify(entry),
    })
    if (!response.ok) throw new Error('Manager handover unavailable. Check access and connection.')
    return response.json()
  }
  const {data,error,reload} = useLiveQuery(() => briefings(),[user.userId,remote],{watch:false})
  async function save(e) {
    e.preventDefault()
    if (busy || !note.trim()) return
    setBusy(true)
    try {
      await briefings({note:note.trim(),attention})
      setNote('')
      setAttention(false)
      await reload()
      toast.success('Handover saved')
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  if (!write && !data?.length && !error) return null
  const entries = error ? [] : data || []
  const render = row => <div key={row.id} className="row-line">
    <span className="grow" style={{overflowWrap:'anywhere'}}>
      <strong>{row.attention ? 'Owner attention requested' : 'Operations update'}</strong>
      <span className="r-sub">{row.author} · {formatDateTime(row.createdAt)}</span>
      {row.note}
    </span>
  </div>
  return <Card className="mb-3">
    <CardHead title="Manager handover"><Button variant="quiet" onClick={reload}>Refresh</Button></CardHead>
    {error && <p role="alert">{error.message}</p>}
    {entries.length > 0 && render(entries[0])}
    {entries.length > 1 && <details><summary>Earlier updates ({entries.length-1})</summary>{entries.slice(1).map(render)}</details>}
    {write && <form onSubmit={save}>
      <label>Update for hospital leadership
        <textarea className="input" rows={2} maxLength={600} required value={note} onChange={e=>setNote(e.target.value)}
          placeholder="What changed, who is following up, and what needs a decision?"/>
      </label>
      <p className="text-muted">Visible to hospital leadership and general managers. Leave out patient details. Use the facility escalation process for urgent issues.</p>
      <div className="row"><label><input type="checkbox" checked={attention} onChange={e=>setAttention(e.target.checked)}/> Request owner attention</label>
        <Button variant="primary" type="submit" disabled={busy || !note.trim()}>Save handover</Button>
      </div>
    </form>}
  </Card>
}
