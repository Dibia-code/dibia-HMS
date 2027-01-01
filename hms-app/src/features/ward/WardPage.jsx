import {Beds} from '../stations/Beds'
import WorklistFinder from '@/components/WorklistFinder'
import CriticalAlert from '@/features/diagnostics/CriticalAlert'
import {useRepo} from '@/data/RepositoryContext'
import {useLiveQuery} from '@/hooks/useLiveQuery'
import { ChartAudience } from '@/hooks/useChartView'
import { useMemo, useRef, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import ClinicalInbox from '@/features/doctor/ClinicalInbox'
import { Button, EmptyState, Pill, usePageHeader } from '@/components'
import { activeOrders } from '../../../../backend/src/ward-chart.js'
import { useWard, useWardNotifications } from './useWard'
import { authorAt, formatWAT, fromWAT, medicationRows, shiftSummary } from './wardTiming'
import { ActualTime, HandoverForm, Note, TakeDutyForm, WardField, WardForm } from './WardForms'
import { COVER_LABELS, NURSING_NOTE_CATEGORIES } from '../../../../backend/src/ward-chart.js'
import WardMedications from './WardMedications'
import OutpatientTriage from '@/features/nursing/OutpatientTriage'
import { AdmissionAssessment, CarePlan, ObservationForm, Partograph, VitalsChart } from './NursingProcess'
import './ward.css'

function useChartWrite(service) {
  const busy = useRef(false)
  const [message, setMessage] = useState(null)
  const [pending, setPending] = useState(null)
  const [saving, setSaving] = useState(false)
  async function send(path, payload, retry = false) {
    if (busy.current || !service.live || (pending && !retry)) return false
    busy.current = true
    setSaving(true)
    setMessage(null)
    try {
      await service.write(path, payload)
      setPending(null)
      const fresh = await service.refresh()
      setMessage({ text: fresh ? 'Saved to the shared ward chart.' : 'Saved. Refresh to see the latest chart.' })
      return true
    } catch (error) {
      const uncertain = !error.status || error.status >= 500
      setPending(uncertain ? { path, payload } : null)
      setMessage({ text: uncertain ? 'Save confirmation was interrupted. Refresh and check the chart before retrying this entry.' : error.message, error: true })
      await service.refresh()
      return false
    } finally {
      busy.current = false
      setSaving(false)
    }
  }
  return { disabled: !service.live || saving || Boolean(pending), saving, pending, message,
    submit: (path, payload) => send(path, { ...payload, id: crypto.randomUUID() }),
    retry: () => send(pending.path, pending.payload, true),
  }
}

function Status({ service, writer }) {
  return <div className="ward-status">
    <div className="ward-actions"><small>{service.live ? 'Updated ' + formatWAT(service.data.serverTime) :
      service.data ? 'Chart may be stale · writes paused · last update ' + formatWAT(service.data.serverTime) : 'Connecting to ward service'}</small>
      <Button size="sm" variant="quiet" onClick={service.refresh}>Refresh chart</Button></div>
    {service.error && <p role="alert">{service.error}</p>}
    {writer.message && <p role={writer.message.error ? 'alert' : 'status'}>{writer.message.text}</p>}
    {writer.pending && <Button size="sm" variant="secondary" disabled={!service.live || writer.saving} onClick={writer.retry}>Retry same saved entry</Button>}
  </div>
}

function Coverage({ chart, disabled, save, clock, eligible }) {
  const { access, events, current } = chart
  const offer = events.findLast((entry) => entry.kind === 'offer')
  const duty = events.findLast((entry) => entry.kind === 'duty')
  const accepted = duty?.offerId && events.find((entry) => entry.id === duty.offerId)
  const nextOffer = offer && duty?.offerId !== offer.id && Date.parse(offer.end) > clock
  return <section className="ward-panel">
    <h3>Shift coverage and handover</h3>
    {current && <p><Pill tone={access.covered ? 'active' : 'critical'}>{access.covered ? `${COVER_LABELS[duty?.coverKind] || COVER_LABELS.rn} on duty` : 'Coverage gap'}</Pill></p>}
    {access.covered && duty && <p>{duty.author} · through {formatWAT(duty.end)}
      {duty.supervisor && <> · supervised by {duty.supervisor}</>}</p>}
    {current && !access.covered && <p>{access.canTakeDuty
      ? 'No one is on ward duty for this patient. You can take duty below, or contact the facility duty lead.'
      : 'No one is on ward duty for this patient. Escalate to the duty lead. Nursing intake remains pending until a verified RN accepts duty.'}</p>}
    {access.canTakeDuty && <TakeDutyForm disabled={disabled} onSave={save} clock={clock} coverKind={access.actorCover} />}
    {accepted && (access.nurse || access.doctor) && <p>Accepted handover: {accepted.note} · {authorAt(accepted)}</p>}
    {nextOffer && <p>Handover offered by {offer.author} · acceptance from {formatWAT(offer.start)}{access.incoming && <> · {offer.note}</>}</p>}
    {access.incoming && <Button variant="primary" size="sm" disabled={disabled}
      onClick={() => save({ kind: 'duty', offerId: offer.id })}>Accept nursing duty</Button>}
    {(access.manager || access.nurse) && <details className="ward-details">
      <summary>Offer a handover</summary>
      <HandoverForm disabled={disabled} onSave={save} clock={clock}
        eligible={eligible.filter((person) => !(access.nurse && person.id === duty?.staffId))} />
    </details>}
    {current && !access.covered && (access.desk || access.manager || access.doctor) && <WardForm title="Coverage escalation"
      blocked={disabled} onSave={(values) => save({ ...values, kind: 'escalation' })} submit="Record escalation">
      <Note label="Duty lead contacted and action taken" />
    </WardForm>}
    {access.desk && <WardForm title="Duty desk update" blocked={disabled}
      onSave={(values) => save({ ...values, kind: 'support-note' })} submit="Record operational note">
      <Note label="Placement or operational update" />
    </WardForm>}
    <ul className="ward-history">
      {events.filter((entry) => ['escalation', 'support-note'].includes(entry.kind)).reverse().map((entry) =>
        <li key={entry.id}><strong>{entry.kind === 'escalation' ? 'Coverage escalation' : 'Operational note'}</strong>
          <div>{entry.note}</div><small>{authorAt(entry)}</small></li>)}
    </ul>
  </section>
}

function ClinicalRecords({ chart, clock, disabled, save, patientSupplyEnabled }) {
  const observations = chart.events.filter((entry) => entry.kind === 'observation').sort((a, b) => b.actualAt.localeCompare(a.actualAt))
  const home = chart.events.filter((entry) => entry.kind === 'reconciliation').reverse()
  const initial = chart.initialObservation
  const [pickAt, setPickAt] = useState(null)
  const formRef = useRef(null)
  return <div className="ward-secondary">
    <section className="ward-panel ward-panel-wide">
      <h3>Observations</h3>
      <VitalsChart age={chart.age} pregnant={chart.pregnant} events={chart.events} initial={initial} onPickTime={chart.current ? (at) => {
        setPickAt(at)
        if (formRef.current) { formRef.current.open = true; formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
      } : null} />
      {initial && <div className="ward-record">
        <strong>Admission observations</strong>
        <p>{[
          initial.bloodPressure && `BP ${initial.bloodPressure} mmHg`, initial.pulse && `Pulse ${initial.pulse} bpm`,
          initial.temperature && `Temperature ${initial.temperature} °C`, initial.oxygen && `SpO₂ ${initial.oxygen}%`,
          initial.respiratoryRate && `Respiratory rate ${initial.respiratoryRate}/min`, initial.consciousness,
        ].filter(Boolean).join(' · ') || 'Values unavailable'}</p>
        <small>{formatWAT(initial.at)} · {initial.author || 'Author unavailable in original record'}</small>
      </div>}
      {!initial && !observations.length && <p>No observations recorded.</p>}
      {observations.map((entry) => <div className="ward-record" key={entry.id}>
        <strong>{formatWAT(entry.actualAt)}</strong><p>{entry.values}</p><small>{authorAt(entry)}</small>
      </div>)}
      {chart.current && <details className="ward-details" ref={formRef}>
        <summary>Record observation</summary>
        <ObservationForm clock={clock} disabled={disabled} save={save} at={pickAt} />
      </details>}
    </section>
    <section className="ward-panel">
      <h3>Home medicines and reconciliation</h3>
      {!home.length && <p>Reconciliation entries are pending.</p>}
      {home.map((entry) => <div className="ward-record" key={entry.id}>
        <strong>{entry.medicine}</strong><p>{entry.note}</p>
        <small>{entry.verifiedSupply ? 'Supply verified · ' : ''}{formatWAT(entry.actualAt)} · {authorAt(entry)}</small>
      </div>)}
      {chart.current && <details className="ward-details">
        <summary>Record reconciliation</summary>
        <WardForm title="Medicine reconciliation" blocked={disabled} submit="Sign reconciliation entry"
          onSave={(values) => save({ ...values, verifiedSupply: values.verifiedSupply === 'on', kind: 'reconciliation', actualAt: fromWAT(values.actualAt) })}>
          <WardField label="Medicine and strength, or none reported"><input name="medicine" required maxLength="500" /></WardField>
          <ActualTime clock={clock} />
          <Note label="Reported regimen, information source, discrepancies and follow-up" />
          {patientSupplyEnabled && <label className="ward-check"><input type="checkbox" name="verifiedSupply" /> Supply verified under facility policy</label>}
        </WardForm>
      </details>}
    </section>
  </div>
}

// Ward nursing notes: everything that happened to the patient, signed and timed.
function NursingNotes({ chart, clock, disabled, save }) {
  const [category, setCategory] = useState('Patient condition')
  const notes = chart.events.filter((entry) => entry.kind === 'nursing-note').sort((a, b) => b.actualAt.localeCompare(a.actualAt))
  const duty = chart.events.findLast((entry) => entry.kind === 'duty')
  const summary = shiftSummary(chart.events, duty?.start)
  return <section className="ward-panel">
    <h3>Nursing notes</h3>
    {summary.length > 0 && <div className="ward-summary">
      <strong>This shift so far (filled in from the chart)</strong>
      <ul>{summary.map((line, index) => <li key={index}>{line}</li>)}</ul>
      <Button size="sm" variant="quiet" onClick={() => navigator.clipboard?.writeText(summary.join('; '))}>Copy for handover</Button>
    </div>}
    {chart.current && <details className="ward-details" open={!notes.length}>
      <summary>Write a nursing note</summary>
      <WardForm title="Nursing note" blocked={disabled} submit="Sign note"
        onSave={(values) => save({ ...values, category, kind: 'nursing-note', actualAt: fromWAT(values.actualAt) })}>
        <div className="ward-note-cats" role="radiogroup" aria-label="What is the note about">
          {NURSING_NOTE_CATEGORIES.map((item) => <button type="button" key={item} role="radio" aria-checked={category === item}
            className={`filter-chip ${category === item ? 'active' : ''}`} onClick={() => setCategory(item)}>{item}</button>)}
        </div>
        <ActualTime clock={clock} />
        <Note label="What happened, what you did, and how the patient responded" />
      </WardForm>
    </details>}
    {!notes.length && <p>No nursing notes yet.</p>}
    {notes.map((entry) => <div className="ward-record" key={entry.id}>
      <strong>{entry.category} · {formatWAT(entry.actualAt)}</strong><p>{entry.note}</p><small>{authorAt(entry)}</small>
    </div>)}
  </section>
}

function AdmissionChart({ chart, service, writer }) {
  const { user } = useAuth()
  const orders = useMemo(() => activeOrders(chart.events), [chart.events])
  const save = (payload) => writer.submit('/' + encodeURIComponent(chart.id) + '/events', payload)
  const clinical = chart.access.nurse || chart.access.doctor
  return <article className="ward-chart">
    <header className="ward-patient">
      <h2>{chart.name}</h2>
      <p>{chart.identifier} · {chart.visitNo} · {[chart.admission.ward, chart.admission.bed].filter(Boolean).join(' / ') || 'Placement pending'}</p>
      {clinical && <p>Allergies: {chart.allergies || 'Unconfirmed. Check the patient record.'}</p>}
      {clinical && chart.admission.decisionBy && <p>Admitting clinician: {chart.admission.decisionBy}</p>}
      <small>Admitted {formatWAT(chart.admission.admittedAt)}{!chart.current && ' · Closed admission'}</small>
    </header>
    {clinical && <WardMedications chart={chart} orders={orders} clock={service.clock} disabled={writer.disabled} save={save}
      medicationEnabled={service.data.medicationEnabled} patientSupplyEnabled={service.data.patientSupplyEnabled} />}
    <Coverage chart={chart} disabled={writer.disabled} save={save} clock={service.clock} eligible={service.data.eligible} />
    {clinical && <NursingNotes chart={chart} clock={service.clock} disabled={writer.disabled} save={save} />}
    {clinical && <AdmissionAssessment chart={chart} clock={service.clock} disabled={writer.disabled} save={save} />}
    {clinical && <CarePlan chart={chart} clock={service.clock} disabled={writer.disabled} save={save} />}
    {clinical && chart.pregnant === true && <Partograph chart={chart} clock={service.clock} disabled={writer.disabled} save={save} />}
    {clinical && <ClinicalRecords chart={chart} clock={service.clock} disabled={writer.disabled} save={save}
      patientSupplyEnabled={service.data.patientSupplyEnabled} />}
    {chart.access.nurse && <details className="ward-panel">
      <summary>Signed doctor round handovers</summary>
      <ClinicalInbox embeddedVisitId={chart.id} />
    </details>}
    {clinical && <details className="ward-panel">
      <summary>Ward chart audit history</summary>
      <ul className="ward-history">{[...chart.events].reverse().map((entry) => <li key={entry.id}>
        {entry.kind.replaceAll('-', ' ')} · {authorAt(entry)}{entry.actualAt && <> · actual {formatWAT(entry.actualAt)}</>}
        {entry.state && <> · {entry.state}</>}{entry.note && <> · {entry.note}</>}
      </li>)}</ul>
      {chart.current && chart.events.some((entry) => ['observation', 'administration', 'reconciliation', 'nursing-note'].includes(entry.kind)) &&
        <WardForm title="Add a signed clarification" blocked={writer.disabled} submit="Sign addendum"
          onSave={(values) => save({ ...values, kind: 'addendum' })}>
          <WardField label="Original clinical entry"><select name="targetId" required defaultValue="">
            <option value="">Select entry</option>
            {chart.events.filter((entry) => ['observation', 'administration', 'reconciliation', 'nursing-note'].includes(entry.kind)).reverse().map((entry) =>
              <option key={entry.id} value={entry.id}>{entry.kind} · {formatWAT(entry.actualAt)} · {entry.author}</option>)}
          </select></WardField>
          <Note label="Clarification or correction for clinical review" />
        </WardForm>}
    </details>}
  </article>
}

export function DoctorWardChart({ visitId }) {
  const service = useWard(visitId)
  const writer = useChartWrite(service)
  const chart = service.data?.charts[0]
  return <ChartAudience.Provider value="doctor"><div className="ward-workspace">
    <Status service={service} writer={writer} />
    {chart ? <AdmissionChart chart={chart} service={service} writer={writer} /> :
      service.data && <EmptyState icon="activity" title="This admission is outside your current doctor assignment" />}
  </div></ChartAudience.Provider>
}

export default function WardPage() {
  const repo=useRepo()
  const {data:labOrders}=useLiveQuery(()=>repo.list('diagnostic_orders'),[repo])
  const { user } = useAuth()
  const [selected, setSelected] = useState('')
  const service = useWard()
  const writer = useChartWrite(service)
  const notifications = useWardNotifications(service.data, service.live, user)
  usePageHeader({ title: 'Nursing worklist', subtitle: user.hospitalName }, [user.hospitalName])
  const charts = service.data?.charts || []
  const chosen = charts.find((chart) => chart.id === selected) || charts[0]

  return <div className="ward-workspace">
    {user.hospitalId==='hosp_demo' && !writer.pending && <Beds rows={charts.map(c=>({...c,type:'inpatient'}))} open={c=>setSelected(c.id)}/>}
    {user.roles.includes('nurse') && !user.permDenies?.includes('clinical.workspace') && <OutpatientTriage />}
    {user.permGrants?.includes('ward.support') && <p>{user.name} · Ward support · Operational notes and escalation</p>}
    <Status service={service} writer={writer} />
    {user.hospitalId === 'hosp_demo' && <a className="btn btn-quiet btn-sm"
      href="/ward-handoff-demo.html?staffing=shift-gap&view=nursing">Open fictional nursing walkthrough</a>}
    {charts.some((chart) => chart.access.nurse) && <div className="ward-actions">
      {notifications.supported && <Button variant="secondary" size="sm" onClick={notifications.optIn}>
        {notifications.enabled ? 'Turn off device reminders' : 'Enable device reminders'}
      </Button>}
      {notifications.feedback && <small role="status">{notifications.feedback}</small>}
    </div>}
    {service.data?.wardCover === 'no_rn' && <p className="ward-panel">No RN on staff · Escalate to the clinical lead for safe cover or transfer. Support notes do not complete nursing intake.</p>}
    {service.data?.manager && <details className="ward-panel">
      <summary>Verify nursing credentials</summary>
      <WardForm title="Facility verification record" blocked={writer.disabled} submit="Record licence check"
        onSave={(values) => writer.submit('/credentials/' + encodeURIComponent(values.staffId), {
          reference: values.reference, expiresAt: fromWAT(values.expiresAt),
        })}>
        <WardField label="Nursing staff account"><select name="staffId" required defaultValue="">
          <option value="">Select nurse</option>
          {service.data.eligible.map((person) => <option key={person.id} value={person.id}>{person.name}{person.verified ? ' · Verified' : ''}</option>)}
        </select></WardField>
        <WardField label="NMCN verification reference"><input name="reference" maxLength="200" required /></WardField>
        <WardField label="Licence expires (WAT)"><input name="expiresAt" type="datetime-local" required /></WardField>
      </WardForm>
    </details>}
    {service.data && !charts.length && <EmptyState icon="activity" title="No patients on your current shift worklist"
      hint="Check with the duty lead for an assignment or pending handover." />}
    {chosen && <div className="ward-layout">
      <nav className="ward-panel ward-worklist" aria-label="Shift worklist">
        <h2>Shift worklist</h2>
        <WorklistFinder rows={charts} hint="Find patient or bed" disabled={Boolean(writer.pending)} open={chart=>setSelected(chart.id)}/>
        {charts.map((chart) => {
          const rows = medicationRows(activeOrders(chart.events), chart.events, service.clock)
          const overdue = rows.filter((row) => row.state === 'overdue').length
          const due = rows.filter((row) => row.state === 'due').length
          return <button type="button" key={chart.id} className="ward-patient-link" aria-current={chart.id === chosen.id}
            disabled={Boolean(writer.pending)} onClick={() => setSelected(chart.id)}>
            <strong>{chart.name}</strong>
            {(chart.access.nurse || chart.access.doctor) && labOrders?.filter(o=>o.visitId===chart.id).map(o=><CriticalAlert key={o.id} order={o}/>)}<span>{chart.identifier} · {chart.admission.ward || 'Placement pending'}</span>
            {chart.access.nurse && <span>{overdue} overdue · {due} due</span>}
            {!chart.access.covered && <span>Coverage gap</span>}
            {chart.access.incoming && <span>Handover awaiting acceptance</span>}
          </button>
        })}
      </nav>
      <AdmissionChart key={chosen.id} chart={chosen} service={service} writer={writer} />
    </div>}
  </div>
}
