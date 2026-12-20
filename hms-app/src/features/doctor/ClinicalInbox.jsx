import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { ROLE } from '@/auth/roles'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { usePageHeader, Card, CardHead, Button, EmptyState, Field, Textarea, Pill } from '@/components'
import './clinical.css'
import ResultMedia from '@/features/laboratory/ResultMedia'
import { clinicalDate } from './clinicalFormat'

function InboxPageHeader({ title }) {
  usePageHeader({ title, subtitle: 'Demo Hospital · saved on this device' }, [title])
  return null
}

export default function ClinicalInbox({ laboratory = false, embeddedVisitId }) {
  const { user } = useAuth()
  const repo = useRepo()
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const [results, setResults] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const title = laboratory ? 'Laboratory worklist' : 'Nursing workspace'
  if ((laboratory && user?.hospitalId !== 'hosp_demo') || user?.permDenies?.includes('clinical.workspace') ||
      !user?.roles?.includes(laboratory ? ROLE.LABORATORY_TECHNICIAN : ROLE.NURSE)) {
    return <EmptyState icon="activity" title="This inbox requires the matching clinical role" />
  }
  const items = (visits || []).filter((visit) => !embeddedVisitId || visit.id === embeddedVisitId).flatMap((visit) =>
    (laboratory ? visit.clinical?.orders || [] : visit.status !== 'closed' ? visit.clinical?.rounds || [] : [])
      .map((entry) => ({ visit, entry }))).sort((a, b) => b.entry.at.localeCompare(a.entry.at))

  async function record(visit, entry) {
    setBusy(true)
    setError('')
    try {
      await repo.recordDemoClinical({
        visitId: visit.id, revision: visit.clinical.revision, actorId: user.userId,
        action: laboratory ? 'clinical.result' : 'clinical.handover_acknowledged',
        change: (clinical, stamp) => laboratory ? {
          orders: clinical.orders.map((order) => order.id === entry.id
            ? { ...order, status: 'final', result: { ...stamp, text: results[entry.id].trim() } }
            : order),
        } : {
          acknowledgements: { ...clinical.acknowledgements, [entry.id]: stamp },
        },
      })
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }
  return <div className="clinical-visit">
    {!embeddedVisitId && <InboxPageHeader title={title} />}
    {!laboratory && !embeddedVisitId && (
      <Card>
        <CardHead title="Ward intake and medication rounds" />
        <p className="text-muted">Walk through a fictional shift handover, chart observations and review scheduled medication.</p>
        <a className="btn btn-quiet btn-sm" href="/ward-handoff-demo.html?staffing=shift-gap&view=nursing">Open nursing walkthrough</a>
      </Card>
    )}
    {error && <p role="alert">{error}</p>}
    {!items.length && <EmptyState icon="activity" title={laboratory ? 'No investigation orders yet' : 'No signed ward handovers yet'} />}
    {items.map(({ visit, entry }) => {
      const done = laboratory ? entry.result : visit.clinical.acknowledgements?.[entry.id]
      return <Card key={entry.id}>
        <CardHead title={visit.patientName}><Pill tone={done ? 'active' : 'pending'}>
          {done ? (laboratory ? 'Final' : 'Acknowledged') : (laboratory ? 'Requested' : 'Needs review')}
        </Pill></CardHead>
        <p className="text-muted">{visit.dibiaId} · {visit.visitNo}{!laboratory && ` · ${visit.admission?.ward || 'Ward pending'} / ${visit.admission?.bed || 'Bed pending'}`}</p>
        <p>{entry.author} · {clinicalDate(entry.at)}</p>
        <p>{laboratory ? entry.name : entry.fields.plan}</p>
        {laboratory && <ResultMedia visitId={visit.id} orderId={entry.id} editable />}
        {done ? <p role="status">{done.text || 'Acknowledged'} · {done.author} · {clinicalDate(done.at)}</p> : <>
          {laboratory && <Field label="Final result" htmlFor={`result-${entry.id}`}>
            <Textarea id={`result-${entry.id}`} value={results[entry.id] || ''} onChange={(event) => setResults((previous) => ({
              ...previous, [entry.id]: event.target.value,
            }))} />
          </Field>}
          <Button variant="primary" disabled={busy || (laboratory && !results[entry.id]?.trim())}
            onClick={() => record(visit, entry)}>{laboratory ? 'Release final result' : 'Acknowledge handover'}</Button>
        </>}
      </Card>
    })}
  </div>
}
