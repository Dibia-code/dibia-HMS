import { DiagnosticOrderForm, ReleasedDiagnostic } from '@/features/diagnostics/DiagnosticsPage'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useEffect, useState } from 'react'
import { DoctorWardChart } from '@/features/ward/WardPage'
import { Button, Card, CardHead, Field, Input, Select, Textarea, Pill } from '@/components'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import ConsultationPrescription from './ConsultationPrescription'
import { clinicalDate } from './clinicalFormat'
import './clinical.css'

const fields = {
  reason: 'Reason for visit', history: 'Relevant history and current medicines', exam: 'Examination',
  observations: 'Additional observations and vitals', workingDiagnosis: 'Working diagnosis',
  finalDiagnosis: 'Final diagnosis (if established)', assessment: 'Assessment', plan: 'Plan and instructions',
}
const roundFields = { ...fields, reason: 'Reason for review', plan: 'Plan, escalation and handover instructions' }
const dispositions = {
  review: 'Continue clinical review', pharmacy: 'Pharmacy', cashier: 'Cashier',
  followup: 'Follow-up', referral: 'Referral', admission: 'Request admission', complete: 'Complete visit',
}

export default function ClinicalVisit({ visit, patient, history, prescriptions, onBack }) {
  const { user } = useAuth()
  const repo = useRepo()
  const round = visit.type === 'inpatient'
  const [clinical, setClinical] = useState(visit.clinical || {})
  const [form, setForm] = useState(() => clinical[round ? 'roundDraft' : 'draft']?.fields || {})
  const [orderEncounter, setOrderEncounter] = useState(null)
  const { data: diagnostics } = useLiveQuery(() => repo.list('diagnostic_orders', {
    filter: (order) => order.visitId === visit.id && order.patientId === patient.id,
  }), [repo, visit.id, patient.id])
  const [amendment, setAmendment] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [prescribing, setPrescribing] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [newRound, setNewRound] = useState(false)
  const draftKey = round ? 'roundDraft' : 'draft'
  const signed = round ? clinical.rounds?.at(-1) : clinical.consultation
  const editing = visit.status !== 'closed' && (!signed || (round && (newRound || clinical.roundDraft)))
  const allergy = Array.isArray(patient.allergies) ? patient.allergies.join(', ') : patient.allergies
  const currentEncounter = clinical[draftKey]?.id || signed?.id

  async function save(action, change, success) {
    if (busy) return false
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const record = await repo.recordDemoClinical({
        visitId: visit.id, revision: clinical.revision || 0, actorId: user.userId, action, change,
      })
      setClinical(record.clinical)
      setMessage(success)
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      setBusy(false)
    }
  }
  function changeField(key, value) {
    setMessage('')
    setForm((previous) => ({ ...previous, [key]: value }))
  }
  function saveDraft() {
    return save('clinical.draft_saved', (current, entry) => ({
      [draftKey]: { ...entry, id: current[draftKey]?.id || entry.id, fields: form },
      ...(!round && visit.status === 'waiting' ? { status: 'with_doctor' } : {}),
    }), 'Draft saved on this device')
  }
  const unsavedRound = round && editing && Object.keys(form).length > 0 &&
    JSON.stringify(form) !== JSON.stringify(clinical.roundDraft?.fields || {})

  useEffect(() => {
    if (!unsavedRound || busy || error) return
    const timer = setTimeout(saveDraft, 500)
    return () => clearTimeout(timer)
  })

  async function leaveVisit() {
    if (!unsavedRound || await saveDraft()) onBack()
  }

  async function sign() {
    const destination = round ? 'review' : form.destination || 'review'
    if (destination === 'pharmacy' && !prescriptions.some((item) => item.encounterId === currentEncounter && currentEncounter)) {
      setError('Send a prescription for this encounter before routing the patient to Pharmacy.')
      return
    }
    if (!form.reason?.trim() || !form.assessment?.trim() || !form.plan?.trim() ||
        (!round && ['followup', 'referral', 'admission'].includes(destination) && !form.destinationDetail?.trim())) {
      setError('Enter the reason, assessment, plan and any required destination details before signing.')
      return
    }
    const status = { pharmacy: 'at_pharmacy', cashier: 'at_cashier' }[destination]
    const saved = await save(round ? 'clinical.round_signed' : 'clinical.consultation_signed', (current, entry) => {
      const note = { ...entry, id: current[draftKey]?.id || entry.id, fields: { ...form, destination } }
      if (round) return { roundDraft: null, rounds: [...(current.rounds || []), note] }
      return { draft: null, consultation: note, ...(status ? { status } : {}) }
    }, round ? 'Round signed. Nursing can review the handover.' : 'Consultation signed.')
    if (saved) setNewRound(false)
  }
  async function startDiagnosticOrder() {
    if (currentEncounter && !(round && newRound && !clinical.roundDraft)) {
      setOrderEncounter(currentEncounter)
      return
    }
    if (await saveDraft()) {
      const latest = await repo.get('visits', visit.id)
      setOrderEncounter(latest?.clinical?.[draftKey]?.id || null)
    }
  }

  return <div className="clinical-visit">
    <Button variant="quiet" disabled={busy} onClick={leaveVisit}>Back to worklist</Button>
    <header className="clinical-banner">
      <div><div className="clinical-kicker">{round ? 'Ward rounds' : 'Outpatient consultation'} · Demo Hospital</div>
        <h2>{patient.fullName}</h2>
        <div>{patient.dibiaId} · {visit.visitNo} · {round ? [visit.admission?.ward, visit.admission?.bed].filter(Boolean).join(' / ') : visit.route?.department || 'General outpatient'}</div></div>
      <Pill tone={signed ? 'active' : 'pending'}>{signed && !editing ? 'Signed' : clinical[draftKey] ? 'Draft saved' : 'Ready to review'}</Pill>
    </header>
    {round && <details className="ward-panel">
      <summary>Shared ward chart and medication administration</summary>
      <DoctorWardChart visitId={visit.id} />
    </details>}
    <div className="clinical-layout">
      <aside className="clinical-context">
        <Card><CardHead title="Patient context" />
          <dl>
            <dt>Allergies</dt><dd>{allergy || 'Not recorded. Confirm with the patient.'}</dd>
            <dt>Date of birth</dt><dd>{patient.dob || 'Not recorded'}</dd>
            {round && <>
                <dt>Admission placement</dt><dd>{[visit.admission?.ward, visit.admission?.bed].filter(Boolean).join(' · ') || 'Placement pending'}</dd>
                <dt>Admitting clinician</dt><dd>{visit.admission?.decisionBy || 'Not recorded'}</dd>
              </>}
            <dt>Recent vitals</dt><dd>{visit.vitals ? <>
              <span className="clinical-vital-line">BP {visit.vitals.bloodPressure} mmHg · HR {visit.vitals.pulse} bpm</span>
              <span className="clinical-vital-line">{visit.vitals.temperature} °C · SpO₂ {visit.vitals.oxygen}%</span>
              {clinicalDate(visit.vitals.at)}
            </> : 'No observations recorded for this visit'}</dd>
            <dt>Medication record</dt><dd>{prescriptions.length ? prescriptions.map((rx) => (
              <span key={rx.id} className="clinical-vital-line">{rx.lines?.map((item) => item.drugName).join(', ')} · {rx.status}</span>
            )) : 'No prescriptions on file'}</dd>
            <dt>Visit history</dt><dd>{history.length ? history.map((prior) => (
              <span key={prior.id} className="clinical-vital-line">{prior.visitNo} · {prior.clinical?.consultation?.fields?.finalDiagnosis || prior.route?.department || prior.status}</span>
            )) : 'No earlier visits recorded'}</dd>
          </dl>
        </Card>
      </aside>
      <div className="clinical-content">
        <Card>
          <CardHead title={round ? 'Round notes' : 'Consultation note'} />
          {(round ? clinical.rounds || [] : signed ? [signed] : []).map((note) => (
            <details className="clinical-note" key={note.id} open={!round}>
              <summary>Signed by {note.author} · {clinicalDate(note.at)}</summary>
              <dl>{Object.entries(round ? roundFields : fields).filter(([key]) => note.fields[key]).map(([key, label]) => (
                <div key={key}><dt>{label}</dt><dd>{note.fields[key]}</dd></div>
              ))}</dl>
              {round && clinical.acknowledgements?.[note.id] && <p>Acknowledged by {clinical.acknowledgements[note.id].author} · {clinicalDate(clinical.acknowledgements[note.id].at)}</p>}
              {!round && <p><strong>Next step</strong> {dispositions[note.fields.destination]} {note.fields.destinationDetail}</p>}
              {!round && ['admission', 'complete'].includes(note.fields.destination) && <p className="text-muted">Use the visit queue to {note.fields.destination === 'admission' ? 'confirm admission and assign a bed' : 'close the visit after outstanding services'}.</p>}
            </details>
          ))}
          {(clinical.addenda || []).map((note) => <div className="clinical-note" key={note.id}>
            <strong>Correction to {clinicalDate((round ? clinical.rounds?.find((item) => item.id === note.encounterId) : signed)?.at || note.at)} · {note.author} · {clinicalDate(note.at)}</strong><p>{note.text}</p>
          </div>)}
          {editing ? <>
            <fieldset className="clinical-form" disabled={busy}>
              {Object.entries(round ? roundFields : fields).map(([key, label]) => (
                <Field key={key} label={label} htmlFor={key} required={['reason', 'assessment', 'plan'].includes(key)}>
                  <Textarea id={key} rows={2} value={form[key] || ''} onChange={(event) => changeField(key, event.target.value)} />
                </Field>
              ))}
              {!round && <>
                <Field label="Next step" htmlFor="destination">
                  <Select id="destination" value={form.destination || 'review'} onChange={(event) => changeField('destination', event.target.value)}>
                    {Object.entries(dispositions).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                  </Select>
                </Field>
                {['followup', 'referral', 'admission'].includes(form.destination) &&
                  <Field label="Date or receiving team and instructions" htmlFor="destination-detail" required>
                    <Input id="destination-detail" value={form.destinationDetail || ''} onChange={(event) => changeField('destinationDetail', event.target.value)} />
                  </Field>}
              </>}
            </fieldset>
            <div className="clinical-actions">
              {!round && <Button variant="secondary" disabled={busy} onClick={saveDraft}>Save draft</Button>}
              {round && error && unsavedRound && <Button variant="secondary" disabled={busy} onClick={saveDraft}>Retry draft save</Button>}
              <Button variant="primary" disabled={busy} onClick={sign}>{round ? 'Sign round & hand over' : 'Sign consultation'}</Button>
            </div>
          </> : signed && <>
            {round && visit.status !== 'closed' && <Button variant="primary" onClick={() => { setForm({}); setNewRound(true) }}>Start next round</Button>}
            <Field label="Correction or addendum" htmlFor="clinical-addendum">
              <Textarea id="clinical-addendum" value={amendment} onChange={(event) => setAmendment(event.target.value)} />
            </Field>
            <Button variant="secondary" disabled={busy || !amendment.trim()} onClick={async () => {
              if (await save('clinical.addendum', (current, entry) => ({
                addenda: [...(current.addenda || []), { ...entry, encounterId: signed.id, text: amendment.trim() }],
              }), 'Correction added to the signed record.')) setAmendment('')
            }}>Append correction</Button>
          </>}
          {error && <p className="clinical-feedback" role="alert">{error}</p>}
          {message && <p className="clinical-feedback" role="status">{message}</p>}
        </Card>
        <Card><CardHead title="Orders and results" />
          {(clinical.orders || []).map((item) => <div className="row-line" key={item.id}>
            <span className="grow"><strong>{item.name}</strong><span className="clinical-vital-line">{item.result?.text || 'Waiting for Laboratory'}{item.result && ` · ${item.result.author}`}</span></span>
            <Pill tone={item.status === 'final' ? 'active' : 'pending'}>{item.status === 'final' ? 'Final' : 'Requested'}</Pill>
          </div>)}
          {(diagnostics || []).map((order) => <div key={order.id} className="mt-2">
            <p><strong>{order.service.name}</strong> · {order.releases.length ? 'Report available' : order.status === 'cancelled' ? 'Cancelled' : 'Awaiting released report'}</p>
            <ReleasedDiagnostic order={order} hospital={user.hospitalName} />
          </div>)}
          {visit.status !== 'closed' && <>
            {orderEncounter ? <>
              <DiagnosticOrderForm visit={visit} encounterId={orderEncounter} onCreated={() => {
                setOrderEncounter(null)
                setMessage('Order sent to the Diagnostics worklist.')
              }} />
              <Button variant="quiet" onClick={() => setOrderEncounter(null)}>Close order form</Button>
            </> : <Button variant="secondary" disabled={busy} onClick={startDiagnosticOrder}>Order investigation</Button>}
            <div className="clinical-prescribe">
              <label><input type="checkbox" checked={reviewed} onChange={(event) => setReviewed(event.target.checked)} /> I reviewed allergy status and current medicines</label>
              <Button variant="secondary" disabled={busy || !reviewed} onClick={async () => {
                if ((currentEncounter && !(round && newRound && !clinical.roundDraft)) || await saveDraft()) setPrescribing(true)
              }}>Write prescription</Button>
            </div>
          </>}
        </Card>
      </div>
    </div>
    {prescribing && <ConsultationPrescription visit={visit} patient={patient} encounterId={clinical[draftKey]?.id || signed?.id}
      onClose={() => setPrescribing(false)} onSent={() => { setPrescribing(false); setMessage('Prescription sent to Pharmacy.') }} />}
  </div>
}
