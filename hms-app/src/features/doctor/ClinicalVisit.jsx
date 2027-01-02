import {RequestPanel} from './TeamRequests'
import {Beds} from '../stations/Beds'
import {draftStore} from '@/components/shell/draftStore'
import {getDB} from '@/data/db'
import { complaintOrder } from '@/lib/complaintOrder'
import Capacity from '../departments/Capacity'
import { Signature } from '../departments/Signature'
import { PrintLetter } from '../departments/PrintLetter'
import { visitLetter } from '../departments/letters'
import { hmsDemoModeEnabled } from '@/lib/runtimeMode'
import {permits} from '../../../../backend/src/shared/doctor-level.js'
import {useHospital} from '@/hooks/useHospital'
import {pressureCategory,ageYears} from '../../../../backend/src/vital-safety.js'
import CriticalAlert from '@/features/diagnostics/CriticalAlert'
import { allergySource, classOf, medicationAlerts } from '@/lib/interactions'
import { useEffect, useRef, useState } from 'react'
import { DiagnosticOrderForm, ReleasedDiagnostic } from '@/features/diagnostics/DiagnosticsPage'
import ResultMedia from '@/features/laboratory/ResultMedia'
import { VitalsForm } from '@/features/nursing/OutpatientTriage'
import { GrowthPanel } from '@/features/growth/GrowthPanel'
import { isChild } from '@/lib/growth'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { naira } from '@/lib/format'
import { DoctorWardChart } from '@/features/ward/WardPage'
import { Button, Card, CardHead, Field, Icon, Input, Textarea, Pill } from '@/components'
import { ageFrom } from '@/lib/labForms'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import ConsultationPrescription from './ConsultationPrescription'
import { clinicalDate } from './clinicalFormat'

import { CONSULTATION_FIELDS, consultationDiagnosis, consultationEntries, isCrossFacilityField, missingRequired, orderBlockers } from '@/lib/consultationRecord'
import './clinical.css'
import { useRecordView } from '@/hooks/useRecordView'
import NoteField from '@/features/clinical-assist/NoteField'
import { ScribeButton } from '@/features/clinical-assist/VoiceScribe'
import { CLERKING_SCRIBE_FIELDS, ROUND_SCRIBE_FIELDS } from '@/lib/scribe'
import { rememberPhrases } from '@/lib/phraseAssist'

const DIAGNOSIS_FIELDS = ['diagnosis', 'workingDiagnosis', 'finalDiagnosis']
const PANEL_KEY = 'dibia.clerking.background'
const readPanel = () => { try { return localStorage.getItem(PANEL_KEY) !== 'hidden' } catch { return true } }

const roundFields = {
  reason: 'Reason for review', history: 'Relevant history and current medicines', exam: 'Examination',
  observations: 'Additional observations and vitals', workingDiagnosis: 'Working diagnosis',
  finalDiagnosis: 'Final diagnosis (if established)', assessment: 'Assessment', plan: 'Plan, escalation and handover instructions',
}
// The clerking sheet, in the order a doctor takes a history.
const NOTE_SECTIONS = [
  { title: 'Complaint and history', keys: ['presentingComplaint', 'historyOfPresentingComplaint'] },
  { title: 'Background', keys: ['drugAllergyHistory', 'pastMedicalSurgicalHistory', 'familySocialHistory'] },
  { title: 'Examination', keys: ['examination'] },
  { title: 'Diagnosis and plan', keys: ['diagnosis', 'treatmentPlan'] },
]
const ROUND_SECTIONS = [
  { title: 'Review', keys: ['reason', 'history'] },
  { title: 'Findings', keys: ['exam', 'observations'] },
  { title: 'Assessment and plan', keys: ['workingDiagnosis', 'finalDiagnosis', 'assessment', 'plan'] },
]
const PLACEHOLDERS = {
  presentingComplaint: 'e.g. Fever and headache for 3 days',
  historyOfPresentingComplaint: 'Onset, duration, character, associated symptoms, what has been tried',
  drugAllergyHistory: 'Current medicines and herbal remedies. Record allergies separately above.',
  pastMedicalSurgicalHistory: 'Hypertension, diabetes, sickle cell, asthma, previous surgery, transfusions',
  familySocialHistory: 'Family illness, occupation, alcohol, smoking, living situation',
  examination: 'General appearance, then systems: CVS, RS, abdomen, CNS',
  diagnosis: 'Working diagnosis and differentials',
  treatmentPlan: 'Investigations, treatment, advice and follow-up',
  reason: 'Why the patient is being reviewed today', plan: 'Changes, escalation criteria and handover to nursing',
}

// Where the patient goes in the queue once the consultation is signed.
const statusAfterSigning = { pharmacy: 'at_pharmacy', cashier: 'at_cashier', complete: 'at_cashier', followup: 'at_cashier', referral: 'at_cashier' }
const dispositions = {
  review: 'Continue clinical review', pharmacy: 'Pharmacy', cashier: 'Cashier',
  followup: 'Follow-up', referral: 'Referral', admission: 'Request admission', complete: 'Complete visit',
}

export default function ClinicalVisit({ visit, patient: initialPatient, history, prescriptions, onBack, bedRows, onBed }) {
  const { user } = useAuth()
  const {config}=useHospital()
  const allowed=task=>permits(config.doctorPolicy,user.userId,task)
  const grade=config.doctorPolicy.levels[user.userId]||'unassigned'
  const draftOnly=['student','unassigned'].includes(grade)
  const repo = useRepo()
  const [saved, setSaved] = useState(null)
  const patient = saved?.id === initialPatient.id && saved.updatedAt >= initialPatient.updatedAt ? saved : initialPatient
  const [substance, setSubstance] = useState('')
  const [reaction, setReaction] = useState('')
  const [severity, setSeverity] = useState('severe')
  const [notes, setNotes] = useState('')
  const legacy = allergySource(patient).filter(a=>typeof a==='string')
  const historyText = form => form?.drugAllergyHistory || ''
  const recorded = patient.allergyList?.length || patient.noKnownAllergies
  async function recordAllergy(none) {
    if(draftOnly)return setError('A qualified doctor must review the allergy record.')
    try {
      const latest = await repo.get('patients',patient.id)
      if (latest.updatedAt !== patient.updatedAt) throw Error('Patient record changed. Reopen this visit.')
      const stamp = {by:user.userId, at:new Date().toISOString()}
      const list = [...(patient.allergyList || [])]
      if (none && (list.length || legacy.length)) throw Error('Review existing allergies before recording none.')
      if (!none) {
        if (!substance.trim() || !reaction.trim()) throw Error('Enter the substance and reaction.')
        list.push({...stamp,substance:substance.trim(),drugClass:classOf(substance.toLowerCase()) || '',reaction:reaction.trim(),severity,notes})
      }
      const updated = await repo.update('patients',patient.id,{allergyList:list, allergyReview:stamp, noKnownAllergies:none,
        legacyAllergies:legacy, allergies:none ? 'No known allergies' : [...new Set([...legacy,...list.map(a=>a.substance)])]})
      setSaved(updated)
      setReviewed(false)
      setSubstance('')
      setReaction('')
      setNotes('')
      setError('')
    } catch(e) { setError(e.message) }
  }
  const round = visit.type === 'inpatient'
  useRecordView({ recordType: round ? 'ward_round' : 'consultation', recordId: visit.id, patientId: patient.id, patientName: patient.fullName, label: `${round ? 'ward round notes' : 'consultation'} ${visit.visitNo}` })
  const [original,setOriginal]=useState(null)
  const [mark,setMark]=useState(null)
  const [clinical, setClinical] = useState(visit.clinical || {})
  const [form, setForm] = useState(() => clinical[round ? 'roundDraft' : 'draft']?.fields ||
    {})
  const [test, setTest] = useState('')
  const [amendment, setAmendment] = useState('')
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [prescribing, setPrescribing] = useState(false)
  const [reviewed, setReviewed] = useState(false)
  const [ordering, setOrdering] = useState(false)
  const [recordingVitals, setRecordingVitals] = useState(false)
  const [fieldErrors, setFieldErrors] = useState({})
  const [showBackground, setShowBackground] = useState(readPanel)
  const [dictatingKey, setDictatingKey] = useState(null)
  const [autosaving, setAutosaving] = useState(false)
  const inFlight = useRef(false)
  // Only the doctor's own typing counts (not the allergy line we prefill), so opening a record never moves the patient.
  const [touched, setTouched] = useState(false)
  function toggleBackground() {
    setShowBackground((open) => {
      try { localStorage.setItem(PANEL_KEY, open ? 'hidden' : 'shown') } catch { /* private mode */ }
      return !open
    })
  }
  const { data: diagnostics } = useLiveQuery(() => repo.list('diagnostic_orders', {
    filter: (item) => item.visitId === visit.id && item.patientId === patient.id,
  }), [repo, visit.id, patient.id])
  const [newRound, setNewRound] = useState(false)
  const draftKey = round ? 'roundDraft' : 'draft'
  const signed = round ? clinical.rounds?.at(-1) : clinical.consultation
  const editing = visit.status !== 'closed' && (!signed || (round && (newRound || clinical.roundDraft)))
  // Keep an encrypted recovery copy during the clinical writer's debounce window.
  const [recovery] = useState(()=>draftStore(getDB,JSON.stringify([user.hospitalId,user.branchId,user.userId,visit.id,visit.patientId,draftKey])))
  const [recoveryNotice,notifyRecovery]=useState('')
  const changed=useRef(false)
  const baseNote=signed?.id||null
  const savedAt=clinical[draftKey]?.at
  const author=clinical[draftKey]?.authorId
  useEffect(()=>{
    if(!hmsDemoModeEnabled() || visit.status==='closed' || (author && author!==user.userId))return
    let live=true
    recovery.read('note').then(copy=>{
      if(!live||changed.current||!copy||copy.baseNote!==baseNote||(!round&&baseNote)||Date.parse(savedAt)>=copy.at)return
      setForm(copy.fields)
      if(round)setNewRound(true)
      setTouched(true)
      notifyRecovery('Recovered unfinished note on this device.')
    }).catch(()=>{if(live)notifyRecovery('Could not check this device for a draft.')})
    return ()=>{live=false}
  },[recovery,baseNote,round,savedAt,author,user.userId,visit.status])
  useEffect(()=>{
    if(!hmsDemoModeEnabled()||!editing||!changed.current)return
    recovery.write('note',{fields:form,at:Date.now(),baseNote}).catch(()=>notifyRecovery('Device recovery unavailable. Save before leaving.'))
  },[recovery,form,editing,baseNote])
  const allergy = Array.isArray(patient.allergies) ? patient.allergies.join(', ') : patient.allergies
  const currentEncounter = clinical[draftKey]?.id || signed?.id

  // quiet: an autosave while the doctor types (no spinner, the form stays editable).
  async function save(action, change, success, { quiet = false } = {}) {
    if(action!=='clinical.draft_saved' && (draftOnly || !allowed(['clinical.investigation_ordered','clinical.team_requested'].includes(action)?'order':'sign'))){
      setError('Save the draft. Reassign the visit in Queue for qualified review and signature.')
      return false
    }
    if (inFlight.current) return false
    inFlight.current = true
    if (quiet) setAutosaving(true)
    else { setBusy(true); setMessage('') }
    setError('')
    try {
      const record = await repo.recordDemoClinical({
        visitId: visit.id, revision: clinical.revision || 0, actorId: user.userId, action, change,
      })
      setClinical(record.clinical)
      if (!quiet) setMessage(success)
      return true
    } catch (err) {
      setError(err.message)
      return false
    } finally {
      inFlight.current = false
      setBusy(false)
      setAutosaving(false)
    }
  }
  // Pharmacy, Laboratory and Diagnostics orders need the reason for the visit and a working diagnosis.
  function readyToOrder() {
    const errors = orderBlockers(editing ? form : signed?.fields || {}, round)
    setFieldErrors(errors)
    if (Object.keys(errors).length) {
      setMessage('')
      setError(`Nothing was sent. ${Object.values(errors).join(' ')}`)
      return false
    }
    return true
  }
  function changeField(key, value) {
    changed.current=true
    setMessage('')
    if (fieldErrors[key] || (key === 'assessment' && fieldErrors.workingDiagnosis)) {
      setFieldErrors((previous) => { const next = { ...previous }; delete next[key]; if (key === 'assessment') delete next.workingDiagnosis; return next })
    }
    setTouched(true)
    setForm((previous) => ({ ...previous, [key]: value }))
  }
  // Saving a draft is what marks the patient "With doctor" in the queue. Opening the record
  // to look at something does not: only writing in the note does, so Reception never has to.
  function saveDraft({ quiet = false } = {}) {
    return save('clinical.draft_saved', (current, entry) => ({
      [draftKey]: { ...entry, id: current[draftKey]?.id || entry.id, fields: form },
      ...(!round && visit.status === 'waiting' ? { status: 'with_doctor' } : {}),
    }), quiet ? '' : 'Draft saved on this device', { quiet })
  }
  const typed = Object.entries(form).some(([key, value]) => key !== 'destination' && String(value || '').trim())
  const unsaved = editing && typed && (touched || Boolean(clinical[draftKey])) && JSON.stringify(form) !== JSON.stringify(clinical[draftKey]?.fields || {})
  const unsavedRound = round && unsaved

  // Autosave while typing: ward rounds quickly, clerking after a short pause.
  useEffect(() => {
    if (!unsaved || busy || autosaving || error) return
    const timer = setTimeout(() => saveDraft({ quiet: true }), round ? 600 : 1500)
    return () => clearTimeout(timer)
  })

  async function leaveVisit() {
    if (!unsaved || await saveDraft()) onBack()
  }

  async function sign() {
    const destination = round ? 'review' : form.destination || 'review'
    if (destination === 'pharmacy' && !prescriptions.some((item) => item.encounterId === currentEncounter && currentEncounter)) {
      setError('Send a prescription for this encounter before routing the patient to Pharmacy.')
      return
    }
    if (round && (!form.reason?.trim() || !form.assessment?.trim() || !form.plan?.trim())) {
      setError('Enter the reason, assessment and plan before signing.')
      return
    }
    const missing = round ? [] : missingRequired(form)
    if (missing.length) {
      setError(`Complete ${missing.join(', ')} before signing.`)
      return
    }
    if (!round && ['followup', 'referral', 'admission'].includes(destination) && !form.destinationDetail?.trim()) {
      setError('Enter the date or receiving team and instructions for this next step.')
      return
    }
    const status = statusAfterSigning[destination]
    const saved = await save(round ? 'clinical.round_signed' : 'clinical.consultation_signed', (current, entry) => {
      const note = { ...entry, ...(hmsDemoModeEnabled() && mark ? {sampleMark:mark}:{}), id: current[draftKey]?.id || entry.id, fields: { ...form, destination } }
      if (round) return { roundDraft: null, rounds: [...(current.rounds || []), note] }
      return { draft: null, consultation: note, ...(status ? { status } : {}) }
    }, round ? 'Round signed. Nursing can review the handover.' : status
      ? `Consultation signed. ${patient.fullName} moved to ${status === 'at_pharmacy' ? 'Pharmacy' : 'Cashier'} in the queue.`
      : destination === 'admission' ? `Admission requested. The ward desk will place ${patient.fullName} in a ward and bed from the Queue.`
        : 'Consultation signed.')
    if (saved) { changed.current=false; notifyRecovery(''); if(hmsDemoModeEnabled())recovery.write('note',null).catch(()=>notifyRecovery('Old recovery copy could not be removed.')); setMark(null); setNewRound(false); rememberPhrases(user.userId, form) }
  }
  async function order() {
    const name = test.trim()
    if (!name || !readyToOrder()) return
    if (await save('clinical.investigation_ordered', (current, entry) => {
      if ((current.orders || []).some((item) => item.status === 'requested' && item.name.toLowerCase() === name.toLowerCase())) {
        throw new Error('An open order already exists for this investigation.')
      }
      const draft = current[draftKey] || (!editing ? null : { ...entry, fields: form })
      return {
        ...(draft ? { [draftKey]: { ...draft, fields: form } } : {}),
        orders: [...(current.orders || []), { ...entry, name, encounterId: draft?.id || signed?.id, status: 'requested' }],
      }
    }, 'Order sent to the demo Laboratory worklist.')) setTest('')
  }

  const sections = round ? ROUND_SECTIONS : NOTE_SECTIONS
  const labels = round ? roundFields : Object.fromEntries(CONSULTATION_FIELDS.map((f) => [f.key, f.label]))
  const requiredKeys = round ? ['reason', 'assessment', 'plan'] : CONSULTATION_FIELDS.filter((f) => f.required).map((f) => f.key)
  const requiredDone = requiredKeys.filter((key) => String(form[key] || '').trim()).length
  const oldNotes = history.map(v=>historyText(v.clinical?.consultation?.fields)).filter(Boolean)
  const unresolved = /allerg|anaphyla|reaction/i.test(historyText(form)) && !/^(no known (drug )?allergies|nkda)\.?$/i.test(historyText(form).trim()) && !patient.allergyList?.length
  const recheck = prescriptions.filter(rx=>rx.patientId===patient.id && !['cancelled','dispensed','completed'].includes(rx.status))
    .flatMap(rx=>medicationAlerts({allergies:allergySource(patient), drugs:(rx.lines||[]).filter(l=>!['cancelled','dispensed'].includes(l.status)).map(l=>({name:l.drugName,generic:l.genericName}))}).filter(a=>a.kind==='allergy'))
  const age = ageFrom(patient.dob) || patient.ageAtRegistration || ''
  const saveState = busy || autosaving ? 'Saving…' : clinical[draftKey] && !unsaved ? `Draft saved ${clinicalDate(clinical[draftKey].at)}` : unsaved ? 'Unsaved changes' : ''
  const vitals = visit.vitals || {}
  const [systolic,diastolic]=String(vitals.bloodPressure || '').split('/')
  const category=pressureCategory({systolic,diastolic,age:ageYears(patient),pregnant:patient.pregnant || visit.pregnant || visit.admission?.pregnant})
  const vitalTiles = [
    ['BP', vitals.bloodPressure, 'mmHg'], ['Pulse', vitals.pulse, 'bpm'], ['Temp', vitals.temperature, '°C'],
    ['Resp', vitals.respiratoryRate, '/min'], ['SpO₂', vitals.oxygen, '%'], ['Weight', vitals.weight, 'kg'],
  ].filter(([, value]) => value)

  return <div className="clinical-visit">
     {bedRows && !busy && !autosaving && <Beds rows={bedRows} open={async v=>{
      if(v.id!==visit.id && (!unsaved || await saveDraft()))onBed(v.id)
    }}/>}
    {recoveryNotice&&<p role="status">{recoveryNotice}</p>}
    <div className="cv-topline">
      <Button variant="quiet" icon="chevronLeft" disabled={busy} onClick={leaveVisit}>Back to worklist</Button>
      <div className="cv-topline-tools">
        {saveState && <span className="cv-save" role="status">{saveState}</span>}
        <button type="button" className="cv-panel-toggle" aria-pressed={!showBackground} onClick={toggleBackground}>
          <Icon name="panel" size={16} />{showBackground ? 'Hide patient background' : 'Show patient background'}
        </button>
      </div>
    </div>
    <header className="clinical-banner">
      <div className="cv-id">
        <p>Doctor level · {grade.replace('_',' ')} {draftOnly?'· Draft only. Request reassignment in Queue for signature.':''}</p>
        <div className="clinical-kicker">{round ? 'Ward round' : 'Outpatient consultation'} · {user.hospitalName || 'Demo Hospital'}</div>
        <h2>{patient.fullName}</h2>
        <div className="cv-chips">
          {patient.sex && <span>{patient.sex === 'male' ? 'Male' : 'Female'}</span>}
          {age !== '' && <span>{age} yrs</span>}
          <span>{patient.dibiaId}</span>
          <span>{visit.visitNo}</span>
          <span>{round ? [visit.admission?.ward, visit.admission?.bed].filter(Boolean).join(' / ') || 'Placement pending' : visit.route?.department || 'Not assigned'}</span>
        </div>
      </div>
      <div className="cv-banner-side">
        <Pill tone={signed && !editing ? 'active' : clinical[draftKey] ? 'info' : 'pending'}>{signed && !editing ? 'Signed' : clinical[draftKey] ? 'Draft' : 'Not started'}</Pill>
        <section>
          {(patient.allergyList || []).map((a,i)=><div key={i}>{a.substance} · {a.drugClass} · {a.severity} · {a.reaction} {a.notes}</div>)}
          {oldNotes.length>0 && <details><summary>Earlier drug and allergy notes for review</summary>{oldNotes.map((text,i)=><p key={i}>{text}</p>)}</details>}
          {unresolved && <p role="alert">Review the allergy in drug history and record it separately before prescribing.</p>}
          {legacy.length>0 && <p>Review earlier allergy text: {legacy.join(', ')}</p>}
          {recheck.map((a,i)=><p role="alert" key={i}>Review active prescription: {a.message}</p>)}
          <details className="allergy-edit"><summary>Record allergy</summary>
          <label>Allergy <input list="substances" value={substance} onChange={e=>setSubstance(e.target.value)}/></label>
          <datalist id="substances">{['Penicillin','Amoxicillin','NSAID','Sulfa','Latex'].map(x=><option key={x}>{x}</option>)}</datalist>
          <label>Reaction <input value={reaction} onChange={e=>setReaction(e.target.value)}/></label>
          <label>Severity <select value={severity} onChange={e=>setSeverity(e.target.value)}><option value="severe">Severe</option><option value="mild">Mild</option></select></label>
          <label>Notes <input value={notes} onChange={e=>setNotes(e.target.value)}/></label>
          <button type="button" onClick={()=>recordAllergy(false)}>Add allergy</button></details>
          {!recorded && !legacy.length && <button type="button" onClick={()=>recordAllergy(true)}>No known allergies</button>}
        </section>
        <div className={`cv-allergy${allergy ? ' has' : ''}`}><Icon name="alert" size={16} />{allergy ? `Allergy: ${allergy}` : patient.allergyList?.length ? 'See recorded allergies' : patient.noKnownAllergies ? 'No known allergies' : 'Allergies not recorded'}</div>
      </div>
      {diagnostics?.map(o=><CriticalAlert key={o.id} order={o}/>)}
      <div className="cv-vitals">
        {vitals.bloodPressure && <strong role={category.startsWith("Urgent")?"alert":undefined}>BP · {category}</strong>}
        {!!vitals.flags?.length && <strong role="alert">Review confirmed readings: {vitals.flags.join(", ")} · {vitals.reason}</strong>}
        {vitalTiles.length ? vitalTiles.map(([label, value, unit]) => <div key={label} className="cv-vital">
          <span>{label}</span><strong>{value}<small>{unit}</small></strong>
        </div>) : <p className="cv-novitals">No vitals for this visit yet.</p>}
        {vitals.at && <span className="cv-vitals-when">{clinicalDate(vitals.at)}{vitals.recordedBy && ` · ${vitals.recordedBy}`}</span>}
        {!round && editing && !recordingVitals && <button type="button" className="cv-vitals-btn" onClick={() => setRecordingVitals(true)}>{visit.vitals ? 'Update vitals' : 'Record vitals'}</button>}
      </div>
    </header>
    {recordingVitals && <Card className="cv-vitals-form"><CardHead title="Record vitals"><Button size="sm" variant="quiet" onClick={() => setRecordingVitals(false)}>Cancel</Button></CardHead>
      <VitalsForm patient={patient} visit={visit} action="clinical.vitals_recorded" submitLabel="Save vitals"
        record={(action, change) => save(action, change, 'Vitals saved.')} onDone={() => setRecordingVitals(false)} />
    </Card>}
    {round && <details className="ward-panel" open={/matern|labour|labor/i.test(visit.admission?.ward || '') || undefined}>
      <summary>{patient.sex === 'male' ? 'Observations chart, nursing record and medicines' : 'Observations chart, partograph, nursing record and medicines'}</summary>
      <DoctorWardChart visitId={visit.id} />
    </details>}
    {isChild(patient.dob) && <details className="ward-panel growth-details" open>
      <summary>Growth chart (WHO)</summary>
      <GrowthPanel patient={patient} audience="doctor" />
    </details>}
    <div className={`clinical-layout${showBackground ? '' : ' wide'}`}>
      {showBackground && <aside className="clinical-context">
        <Card>
          <details className="cv-context" open onToggle={event => {
            if (!event.currentTarget.open && showBackground) toggleBackground()
          }}>
            <summary><span>Patient background</span><Icon name="chevronDown" size={18} /></summary>
            <dl>
              {round && <>
                <dt>Admitting clinician</dt><dd>{visit.admission?.decisionBy || 'Not recorded'}</dd>
              </>}
              {!round && <><dt>Nursing handover</dt><dd>{clinical.triage
                ? <>{clinical.triage.author} · {clinicalDate(clinical.triage.at)}{clinical.triage.note && <span className="clinical-vital-line clinical-triage">{clinical.triage.note}</span>}</>
                : 'No nursing triage. Record vitals here if no nurse is on shift.'}</dd></>}
              <dt>Medicines on record</dt><dd>{prescriptions.length ? prescriptions.map((rx) => (
                <span key={rx.id} className="cv-list-line">{rx.lines?.map((item) => item.drugName).join(', ')} <em>{rx.status}</em></span>
              )) : 'No prescriptions on file'}</dd>
              <dt>Earlier visits</dt><dd>{history.length ? history.map((prior) => (
                <span key={prior.id} className="cv-list-line">{prior.visitNo} · {consultationDiagnosis(prior.clinical?.consultation?.fields) || prior.route?.department || prior.status}</span>
              )) : 'No earlier visits recorded'}</dd>
              <dt>Date of birth</dt><dd>{patient.dob || 'Not recorded'}</dd>
            </dl>
          </details>
        </Card>
      </aside>}
      <div className="clinical-content">
        <Card className="cv-note">
          <CardHead title={round ? 'Round note' : 'Clerking'}>
            <button type="button" className="cv-panel-toggle" onClick={toggleBackground}>
              <Icon name={showBackground ? 'expand' : 'panel'} size={16} />
              {showBackground ? 'Full width' : 'Restore background'}
            </button>
            {editing && <ScribeButton fields={round ? ROUND_SCRIBE_FIELDS : CLERKING_SCRIBE_FIELDS} values={form}
              onChange={changeField} onActiveChange={setDictatingKey} />}
            {editing && <span className="cv-progress" aria-label={`${requiredDone} of ${requiredKeys.length} required sections done`}>
              <span className="cv-progress-bar"><span style={{ width: `${(requiredDone / requiredKeys.length) * 100}%` }} /></span>
              {requiredDone}/{requiredKeys.length} required
            </span>}
          </CardHead>
          {(round ? clinical.rounds || [] : signed ? [signed] : []).map((note) => (
            <details className="clinical-note" key={note.id} open={!round}>
              <summary>Signed by {note.author} · {clinicalDate(note.at)}</summary>
              <dl className="cv-signed">{(round ? Object.entries(roundFields).filter(([key]) => note.fields[key]).map(([key, label]) => ({ key, label, value: note.fields[key] }))
                : consultationEntries(note.fields)).map(({ key, label, value }) => (
                <div key={key}><dt>{label}</dt><dd>{value}</dd></div>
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
            {!round && <p className="cv-legend"><span className="cv-scope shared">Shared</span> can go into the patient&apos;s record at other hospitals. <span className="cv-scope">Private</span> stays in this hospital.</p>}
            <fieldset className="clinical-form" disabled={busy && !autosaving}>
              {sections.map((section, index) => <section key={section.title} className="cv-section">
                <h3><span className="cv-step">{index + 1}</span>{section.title}</h3>
                {section.keys.map((key) => {
                  const required = requiredKeys.includes(key)
                  const label = round ? labels[key] : <>{labels[key]}<span className={`cv-scope${isCrossFacilityField(key) ? ' shared' : ''}`}>{isCrossFacilityField(key) ? 'Shared' : 'Private'}</span></>
                  return <Field key={key} label={label} htmlFor={key} required={required} error={fieldErrors[key]}>
                    <NoteField id={key} field={key} userId={user.userId} rows={['historyOfPresentingComplaint', 'treatmentPlan', 'examination', 'plan', 'exam'].includes(key) ? 3 : 2}
                      placeholder={PLACEHOLDERS[key]} value={form[key] || ''} onChange={(value) => changeField(key, value)}
                      icd={DIAGNOSIS_FIELDS.includes(key)} complaint={round ? `${form.reason || ''} ${form.history || ''}` : form.presentingComplaint}
                      dictating={dictatingKey === key} />
                    {key==='presentingComplaint' && <>
                      <small>One symptom per line with duration. Ask which started first, what changed and what is happening now.</small>
                      {complaintOrder(form[key]) && <div><pre style={{whiteSpace:'pre-wrap'}}>{complaintOrder(form[key])}</pre>
                        <Button type="button" onClick={()=>{setOriginal(form[key]);changeField(key,complaintOrder(form[key]))}}>Use earliest onset first</Button></div>}
                      {original && complaintOrder(original)===form[key] && <Button type="button" onClick={()=>{changeField(key,original);setOriginal(null)}}>Undo sorting</Button>}
                    </>}
                  </Field>
                })}
              </section>)}
              {!round && <section className="cv-section">
                <h3><span className="cv-step">{sections.length + 1}</span>Next step</h3>
                <div className="cv-dispositions" role="radiogroup" aria-label="Next step">
                  {Object.entries(dispositions).map(([key, label]) => <button type="button" role="radio" key={key}
                    aria-checked={(form.destination || 'review') === key} className={(form.destination || 'review') === key ? 'on' : ''}
                    onClick={() => changeField('destination', key)}>{label}</button>)}
                </div>
                {hmsDemoModeEnabled() && form.destination==='referral' && <Capacity visitNo={visit.visitNo} urgent={!!visit.route?.emergency} choose={name=>changeField('destinationDetail',name)}/>}
                {['followup', 'referral', 'admission'].includes(form.destination) &&
                  <Field label="Date or receiving team and instructions" htmlFor="destination-detail" required>
                    <Input id="destination-detail" value={form.destinationDetail || ''} onChange={(event) => changeField('destinationDetail', event.target.value)} />
                  </Field>}
              </section>}
            </fieldset>
              {hmsDemoModeEnabled() && !draftOnly && <Signature actor={user.userId} onChange={setMark}/>}
            <div className="clinical-actions cv-actionbar">
              {!round && <Button variant="secondary" disabled={busy} onClick={() => saveDraft()}>Save draft</Button>}
              {round && error && unsavedRound && <Button variant="secondary" disabled={busy} onClick={() => saveDraft()}>Retry draft save</Button>}
              <Button variant="primary" disabled={busy} onClick={sign}>{round ? 'Sign round & hand over' : form.destination === 'admission' ? 'Sign and request admission' : 'Sign and complete encounter'}</Button>
            </div>
          </> : signed && <>
            {!round && <PrintLetter letter={visitLetter(signed,patient,visit.visitNo)} facility={user.hospitalName} training={hmsDemoModeEnabled() || import.meta.env.VITE_DIBIA_STAGING === 'true'}/>}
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
          {error && <p className="clinical-feedback error" role="alert">{error}</p>}
          {message && <p className="clinical-feedback" role="status">{message}</p>}
        </Card>
        <Card><CardHead title="Orders and results" />
          {hmsDemoModeEnabled() && <RequestPanel visit={visit} clinical={clinical} disabled={busy||autosaving||draftOnly||!allowed('order')} ready={readyToOrder} save={save}/>}
          {visit.status !== 'closed' && <div className="cv-order-tiles">
            <div className="cv-order-tile">
              <h4><Icon name="pill" size={18} />Prescription</h4>
              <label className="cv-check"><input type="checkbox" disabled={!recorded || unresolved || !!substance || !!reaction} checked={!!recorded && !unresolved && reviewed} onChange={(event) => setReviewed(event.target.checked)} /> I reviewed allergies and current medicines</label>
              <Button variant="primary" disabled={!allowed('prescribe') || busy || !reviewed || !recorded || unresolved || !!substance || !!reaction} onClick={async () => {
                if (!readyToOrder()) return
                if ((currentEncounter && !(round && newRound && !clinical.roundDraft)) || await saveDraft()) setPrescribing(true)
              }}>Write prescription</Button>
            </div>
            <div className="cv-order-tile">
              <h4><Icon name="activity" size={18} />Lab and imaging</h4>
              <p className="text-muted">Request slip per department, billed to the visit.</p>
              <Button variant="secondary" disabled={!allowed('order')||ordering} onClick={() => readyToOrder() && setOrdering(true)}>Request tests</Button>
            </div>
            <div className="cv-order-tile">
              <h4><Icon name="edit" size={18} />Quick lab note</h4>
              <Input id="clinical-test" aria-label="Laboratory investigation" placeholder="e.g. RBS now" value={test} onChange={(event) => setTest(event.target.value)} />
              <Button variant="secondary" disabled={busy || !test.trim()} onClick={order}>Send to Laboratory</Button>
            </div>
          </div>}
          {ordering && <div className="cv-order-form">
            <DiagnosticOrderForm visit={visit} onCreated={(last, created) => {
              setOrdering(false)
              setMessage(`${created?.length > 1 ? `${created.length} tests` : 'Test'} sent to the lab and added to the bill for Cashier.`)
            }} />
            <Button variant="quiet" onClick={() => setOrdering(false)}>Close request form</Button>
          </div>}
          {!(clinical.orders || []).length && !(diagnostics || []).length && <p className="text-muted cv-empty">No orders for this visit yet.</p>}
          {(clinical.orders || []).map((item) => <div className="row-line triage-row" key={item.id}>
            <span className="grow"><strong>{item.name}</strong><span className="clinical-vital-line">{item.result?.text || 'Waiting for Laboratory'}{item.result && ` · ${item.result.author}`}</span></span>
            <Pill tone={item.status === 'final' ? 'active' : 'pending'}>{item.status === 'final' ? 'Final' : 'Requested'}</Pill>
            <div className="triage-form"><ResultMedia visitId={visit.id} orderId={item.id} /></div>
          </div>)}
          {(diagnostics || []).map((item) => <div key={item.id} className="row-line triage-row">
            <span className="grow"><strong>{item.service.name}</strong>
              <span className="clinical-vital-line">{naira(item.service.priceKobo / 100)} added to the bill · {item.releases.length ? 'Report released' : item.status === 'cancelled' ? 'Cancelled' : 'With the lab'}</span></span>
            <Pill tone={item.releases.length ? 'active' : 'pending'}>{item.releases.length ? 'Released' : 'Ordered'}</Pill>
            {item.releases.length > 0 && <div className="triage-form"><ReleasedDiagnostic order={item} hospital={user.hospitalName} /></div>}
            <div className="triage-form"><ResultMedia visitId={visit.id} orderId={item.id} /></div>
          </div>)}
        </Card>
      </div>
    </div>
    {prescribing && <ConsultationPrescription visit={visit} patient={patient} encounterId={clinical[draftKey]?.id || signed?.id}
      onClose={() => setPrescribing(false)} onSent={() => { setPrescribing(false); setMessage('Prescription sent to Pharmacy.') }} />}
  </div>
}
