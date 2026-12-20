import {assessVitals,ageYears} from '../../../../backend/src/vital-safety.js'
import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { ROLE } from '@/auth/roles'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { Button, Card, CardHead, EmptyState, Field, Input, Pill, Textarea } from '@/components'
import { clinicalDate } from '@/features/doctor/clinicalFormat'
import { awaitingConsultation, vitalsSummary } from '@/lib/triage'
import { GrowthPanel } from '@/features/growth/GrowthPanel'
import { isChild } from '@/lib/growth'
import '@/features/doctor/clinical.css'

const VITALS = [
  { key: 'bloodPressure', label: 'Blood pressure (mmHg)', placeholder: '120/80', required: true, pattern: '\\d{2,3}/\\d{2,3}' },
  { key: 'pulse', label: 'Pulse (beats/min)', placeholder: '72', required: true, inputMode: 'numeric' },
  { key: 'temperature', label: 'Temperature (°C)', placeholder: '36.8', required: true, inputMode: 'decimal' },
  { key: 'respiratoryRate', label: 'Respiratory rate (breaths/min)', placeholder: '16', inputMode: 'numeric' },
  { key: 'oxygen', label: 'SpO₂ (%)', placeholder: '98', inputMode: 'numeric' },
  { key: 'weight', label: 'Weight (kg)', placeholder: '70', inputMode: 'decimal' },
]

// Nurses and nursing support hand over with vitals. In a facility with no nurse on shift the doctor
// records the same vitals from the consultation (action 'clinical.vitals_recorded').
// `record(action, change)` lets the consultation save through its own revision-aware path.
export function VitalsForm({ visit, patient, onDone, action = 'clinical.triage_handover', submitLabel = 'Hand over to doctor', record }) {
  const triage = action === 'clinical.triage_handover'
  const { user } = useAuth()
  const repo = useRepo()
  const previous = visit.clinical?.triage
  const [values, setValues] = useState(triage && previous ? Object.fromEntries(VITALS.map(({key})=>[key,String(previous.vitals?.[key] ?? '')])) : {})
  const [reason,setReason] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const set = (key, value) => setValues((previous) => ({ ...previous, [key]: value }))

  async function submit(event) {
    event.preventDefault()
    const missing = VITALS.filter((item) => item.required && !values[item.key]?.trim()).map((item) => item.label)
    if (missing.length) {
      setError(`Record ${missing.join(', ')}${triage ? ' before handing over' : ''}.`)
      return
    }
    setBusy(true)
    setError('')
    try {
      const flags = assessVitals(values,ageYears(patient))
      if ((flags.length || (triage && previous)) && !reason.trim()) throw Error('Record why you confirmed or corrected these readings. ' + flags.join(', '))
      if (flags.length && !window.confirm('Confirm the readings after rechecking: ' + flags.join(', '))) return
      const change = (_clinical, entry) => {
        const vitals = { flags, confirmed:!!flags.length, reason:reason.trim(), at: entry.at, recordedBy: entry.author, ...Object.fromEntries(
          VITALS.map(({ key }) => [key, values[key]?.trim() || '']).filter(([, value]) => value)) }
        return triage ? { vitals, triageHistory:previous ? [...(_clinical.triageHistory || []),previous] : [], triage: { ...entry, note: note.trim(), vitals } } : { vitals }
      }
      if (record) {
        if (!await record(action, change)) return
      } else {
        await repo.recordDemoClinical({ visitId: visit.id, revision: visit.clinical?.revision || 0, actorId: user.userId, action, change })
      }
      onDone(visit)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <form onSubmit={submit}>
    <fieldset className="clinical-form" disabled={busy}>
      <label>Reason for correction or confirmation<input value={reason} onChange={e=>setReason(e.target.value)}/></label>
      {VITALS.map((item) => <Field key={item.key} label={item.label} htmlFor={`${visit.id}-${item.key}`} required={item.required}>
        <Input id={`${visit.id}-${item.key}`} value={values[item.key] || ''} placeholder={item.placeholder}
          inputMode={item.inputMode} pattern={item.pattern} onChange={(event) => set(item.key, event.target.value)} />
      </Field>)}
      {triage && <Field label="Triage note for the doctor" htmlFor={`${visit.id}-note`} span2>
        <Textarea id={`${visit.id}-note`} rows={2} value={note} placeholder="e.g. Feels feverish since yesterday, walked in unaided"
          onChange={(event) => setNote(event.target.value)} />
      </Field>}
    </fieldset>
    <div className="clinical-actions">
      <Button type="submit" variant="primary" disabled={busy}>{submitLabel}</Button>
    </div>
    {error && <p className="clinical-feedback" role="alert">{error}</p>}
  </form>
}

export default function OutpatientTriage() {
  const { user } = useAuth()
  const repo = useRepo()
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: patients } = useLiveQuery(() => repo.list('patients'), [repo])
  const [open, setOpen] = useState(null)
  const [growth, setGrowth] = useState(null)
  const [message, setMessage] = useState('')
  if (user?.permDenies?.includes('clinical.workspace') || !user?.roles?.includes(ROLE.NURSE)) return null

  const outpatients = (visits || []).filter(awaitingConsultation)
    .sort((a, b) => Boolean(a.clinical?.triage) - Boolean(b.clinical?.triage) ||
      Boolean(b.route?.emergency) - Boolean(a.route?.emergency) || new Date(a.openedAt) - new Date(b.openedAt))
  const waiting = outpatients.filter((visit) => !visit.clinical?.triage).length

  return <Card>
    <CardHead title="Outpatient triage">
      <Pill tone={waiting ? 'pending' : 'active'}>{waiting ? `${waiting} awaiting vitals` : 'All handed over'}</Pill>
    </CardHead>
    <p className="text-muted">Record vitals for patients sent from Reception, then hand them over to the doctor’s consultation queue.</p>
    {message && <p className="clinical-feedback" role="status">{message}</p>}
    {!outpatients.length && <EmptyState icon="activity" title="No outpatients waiting for the doctor" />}
    {outpatients.map((visit) => {
      const triage = visit.clinical?.triage
      const patient = (patients || []).find((p) => p.id === visit.patientId)
      const child = patient && isChild(patient.dob)
      return <div className="row-line triage-row" key={visit.id}>
        <span className="grow">
          <span className="r-title">{visit.patientName}</span><span className="r-sub">Allergies: {String(patient?.allergies || "") || "Not recorded"}</span>
          <span className="r-sub">{visit.dibiaId} · {visit.visitNo} · {[visit.route?.department, visit.route?.doctor].filter(Boolean).join(' · ') || 'Not assigned'}</span>
          {triage && <span className="r-sub">{vitalsSummary(triage.vitals)} · {triage.author} · {clinicalDate(triage.at)}</span>}
        </span>
        {visit.route?.emergency && <Pill tone="critical">Emergency</Pill>}
        {open === visit.id
          ? <Button size="sm" variant="quiet" onClick={() => setOpen(null)}>Cancel</Button>
          : <Button size="sm" variant="secondary" onClick={() => { setOpen(visit.id); setMessage('') }}>{triage ? 'Correct vitals' : 'Record vitals'}</Button>}
        {child && <Button size="sm" variant="quiet" aria-expanded={growth === visit.id} onClick={() => setGrowth(growth === visit.id ? null : visit.id)}>{growth === visit.id ? 'Hide growth' : 'Growth chart'}</Button>}
        {child && growth === visit.id && <div className="triage-form"><GrowthPanel patient={patient} audience="nurse" /></div>}
        {open === visit.id && <div className="triage-form"><VitalsForm patient={patient} submitLabel={triage ? 'Save correction' : 'Hand over to doctor'} visit={visit} onDone={(done) => {
          setOpen(null)
          setMessage(`${done.patientName} handed over to the doctor with vitals.`)
        }} /></div>}
      </div>
    })}
  </Card>
}
