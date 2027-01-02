import {RequestsInbox} from '../doctor/TeamRequests'
import {useIntakeDraft} from '@/components/shell/IntakeDrafts'
import ContactFields from '@/components/ContactFields'
import FacilityName from '@/components/FacilityName'
import { patientMatches } from '@/lib/intake'
import StaffName from '@/components/StaffName'
import CriticalAlert from './CriticalAlert'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { Button, Card, CardHead, EmptyState, Field, FormGrid, Input, Pill, Select, Textarea, usePageHeader } from '@/components'
import { diagnosticActions, diagnosticServices } from '@/lib/diagnostics'
import { FORM_LABELS, MICRO_ANTIBIOTICS, ageFrom, manualFilm, differentialWarning, criticalStatus, flagValue, missingRequestDetails, referenceText, requestFields, resultLayout, serviceForm } from '@/lib/labForms'
import { settlement } from '@/lib/billing'
import { naira, relativeTime } from '@/lib/format'
import { uuid } from '@/lib/id'
import ResultMedia from '@/features/laboratory/ResultMedia'
import { useRecordView } from '@/hooks/useRecordView'
import './diagnostics.css'

const verifyActions = ['approveCredit', 'sign', 'release', 'amend', 'return', 'cancel']
const detailsRequired = ['approveCredit', 'reject', 'refer', 'route', 'amend', 'return', 'cancel', 'notify']

const STATUS = {
  ordered: { label: 'To collect', tone: 'pending' },
  collected: { label: 'Collected', tone: 'info' },
  received: { label: 'In the lab', tone: 'info' },
  arrived: { label: 'Patient arrived', tone: 'info' },
  rejected: { label: 'Recollect', tone: 'failed' },
  referred: { label: 'Referred out', tone: 'inactive' },
  completed: { label: 'Enter results', tone: 'info' },
  draft: { label: 'Results draft', tone: 'info' },
  review: { label: 'For review', tone: 'interaction' },
  signed: { label: 'Signed', tone: 'active' },
  released: { label: 'Released', tone: 'active' },
  cancelled: { label: 'Cancelled', tone: 'inactive' },
}
const statusOf = (order) => STATUS[order.status] || { label: order.status.replaceAll('_', ' '), tone: 'inactive' }

const FILTERS = [
  { key: 'open', label: 'Open', test: (o) => !['released', 'cancelled'].includes(o.status) },
  { key: 'collect', label: 'To collect', test: (o) => ['ordered', 'rejected'].includes(o.status) },
  { key: 'processing', label: 'In progress', test: (o) => ['received', 'arrived', 'collected', 'referred'].includes(o.status) },
  { key: 'results', label: 'Results to enter', test: (o) => ['completed', 'draft'].includes(o.status) },
  { key: 'review', label: 'For review', test: (o) => ['review', 'signed'].includes(o.status) },
  { key: 'released', label: 'Released', test: (o) => o.status === 'released' },
  { key: 'all', label: 'All', test: () => true },
]

function useDiagnosticCatalogue() {
  const repo = useRepo()
  const { data } = useLiveQuery(() => repo.list('diagnostic_services'), [repo])
  return useMemo(() => {
    const services = new Map(diagnosticServices.map((service) => [service.id, service]))
    for (const row of data || []) services.set(row.serviceId, { ...services.get(row.serviceId), ...row, id: row.serviceId })
    return [...services.values()]
  }, [data])
}

function RequestFieldInput({ field, value, onChange, id }) {
  if (field.key === 'precautions') return <>
    <Input id={id} value={value || ''} placeholder="Nil recorded · not yet checked" onChange={e=>onChange(e.target.value)} />
    {!value && <button type="button" className="fbc-layout" onClick={()=>onChange('None confirmed')}>Checked · none</button>}
  </>
  if (field.options) {
    return <Select id={id} value={value || ''} onChange={(e) => onChange(e.target.value)}>
      <option value="">Choose…</option>
      {field.options.map((o) => <option key={o}>{o}</option>)}
    </Select>
  }
  if (field.multiline) return <Textarea id={id} rows={2} value={value || ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
  return <Input id={id} type={field.type || 'text'} value={value || ''} placeholder={field.placeholder} onChange={(e) => onChange(e.target.value)} />
}

// The request form, laid out like a paper request slip: pick the department,
// tick the tests, then the department's own questions. One order per test.
export function DiagnosticOrderForm({ visit, source = 'clinical', onCreated }) {
  const { user } = useAuth()
  const repo = useRepo()
  const services = useDiagnosticCatalogue().filter((item) => item.active !== false)
  const departments = [...new Set(services.map(serviceForm))]
  const [form, setForm] = useState(departments[0] || 'haematology')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState([])
  const [urgency, setUrgency] = useState(visit.route?.emergency ? 'urgent' : 'routine')
  const [question, setQuestion] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [details, setDetails] = useState({})
  const [referrer, setReferrer] = useState(visit.referrer || { clinician: '', facility: '', phone: '' })
  const [baseId] = useState(uuid)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const q = search.trim().toLowerCase()
  const listed = services.filter((item) => q
    ? [item.name, item.synonyms, item.area].join(' ').toLowerCase().includes(q)
    : serviceForm(item) === form)
  const chosen = services.filter((item) => picked.includes(item.id))
  const fields = chosen.length ? requestFields(chosen[0]) : requestFields({ form })
  const total = chosen.reduce((sum, item) => sum + item.priceKobo, 0)
  const external = source !== 'clinical'

  function toggle(item) {
    const itemForm = serviceForm(item)
    if (!chosen.length || serviceForm(chosen[0]) !== itemForm || (chosen.length === 1 && chosen[0].id === item.id)) setDetails({})
    setPicked((prev) => {
      if (prev.includes(item.id)) return prev.filter((x) => x !== item.id)
      // One department per request slip, as on paper: its questions differ.
      const sameForm = prev.filter((x) => serviceForm(services.find((s) => s.id === x)) === itemForm)
      return [...sameForm, item.id]
    })
    setForm(itemForm)
  }

  async function submit(event) {
    event.preventDefault()
    if (!chosen.length || busy) return
    const missing = missingRequestDetails(chosen[0], details)
    if (!external && !question.trim()) return setError('Enter the clinical details.')
    if (missing.length) return setError(`Complete: ${missing.join(', ')}.`)
    setBusy(true)
    setError('')
    try {
      const created = []
      for (const item of chosen) {
        created.push(await repo.orderDiagnostic({
          id: `${baseId}:${item.id}`, visitId: visit.id, serviceId: item.id, actor: user, urgency, question, diagnosis,
          source, details, referrer: external ? referrer : null,
        }))
      }
      onCreated(created.at(-1), created)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <form className="lab-request" onSubmit={submit}>
    <div className="lab-request-head">
      <strong>{visit.patientName}</strong>
      <span className="text-muted">{visit.dibiaId} · {visit.visitNo}</span>
    </div>

    <div className="lab-step">
      <span className="lab-step-n">1</span>
      <div className="grow">
        <h4>Tests</h4>
        <div className="lab-depts" role="tablist" aria-label="Department">
          {departments.map((d) => <button type="button" role="tab" key={d} aria-selected={!q && form === d}
            className={!q && form === d ? 'on' : ''} onClick={() => { setForm(d); setSearch('') }}>{FORM_LABELS[d]}</button>)}
        </div>
        <Input className="mt-2" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Or search: FBC, MP, widal, chest X-ray…" aria-label="Search tests" />
        <div className="lab-tests">
          {listed.map((item) => <label key={item.id} className={picked.includes(item.id) ? 'on' : ''}>
            <input type="checkbox" checked={picked.includes(item.id)} onChange={() => toggle(item)} />
            <span className="grow">{item.name}{q && <small className="text-muted"> · {FORM_LABELS[serviceForm(item)]}</small>}</span>
            <span className="lab-price">{naira(item.priceKobo / 100)}</span>
          </label>)}
          {!listed.length && <p className="text-muted">No test matches.</p>}
        </div>
      </div>
    </div>

    {chosen.length > 0 && <>
      <div className="lab-step">
        <span className="lab-step-n">2</span>
        <div className="grow">
          <h4>{FORM_LABELS[serviceForm(chosen[0])]} request</h4>
          <FormGrid>
            <Field label="Priority" htmlFor="lab-urgency">
              <Select id="lab-urgency" value={urgency} onChange={(e) => setUrgency(e.target.value)}>
                <option value="routine">Routine</option><option value="urgent">Urgent</option>
              </Select>
            </Field>
            {fields.filter(f => f.required || f.key === 'precautions' || f.key === 'contrast').map((field) => <Field key={field.key} label={field.label} htmlFor={`lab-${field.key}`} required={field.required} span2={field.multiline}>
              <RequestFieldInput id={`lab-${field.key}`} field={field} value={details[field.key]} onChange={(v) => setDetails((d) => ({ ...d, [field.key]: v }))} />
            </Field>)}
            <Field label={external ? 'Reason on slip (optional)' : 'Clinical details'} htmlFor="lab-question" required={!external} span2>
              <Textarea id="lab-question" rows={2} value={question} onChange={(e) => setQuestion(e.target.value)}
                placeholder={external ? 'As written on the referral slip, or the patient’s complaint' : 'Relevant history and examination findings'} />
            </Field>
            <Field label="Diagnosis (if stated)" htmlFor="lab-dx" span2>
              <Input id="lab-dx" maxLength={240} value={diagnosis} onChange={(e) => setDiagnosis(e.target.value)} />
            </Field>
          </FormGrid>
          <details className="mt-2">
            <summary style={{cursor:'pointer'}}>More details (optional) · referral, mobility{fields.some(f => f.key === 'xrayNo') && ' and outside X-ray number'}</summary>
            <FormGrid>
            {fields.filter(f => !f.required && !['precautions', 'contrast'].includes(f.key) && (external || f.key !== 'xrayNo' || serviceForm(chosen[0]) === 'physiotherapy')).map((field) => <Field key={field.key} label={field.label} htmlFor={`lab-${field.key}`} required={field.required} span2={field.multiline}>
              <RequestFieldInput id={`lab-${field.key}`} field={field} value={details[field.key]} onChange={(v) => setDetails((d) => ({ ...d, [field.key]: v }))} />
            </Field>)}
            {external && <>
              <Field label="Referring doctor" htmlFor="lab-ref-doc" hint="Leave blank for self-referred">
                <StaffName id="lab-ref-doc" value={referrer.clinician} onChange={(e) => setReferrer({ ...referrer, clinician: e.target.value })} />
              </Field>
              <Field label="Referring facility" htmlFor="lab-ref-fac">
                <FacilityName id="lab-ref-fac" value={referrer.facility} onChange={(e) => setReferrer({ ...referrer, facility: e.target.value })} />
              </Field>
            </>}
            </FormGrid>
          </details>

        </div>
      </div>
      <div className="lab-request-foot">
        <span>{chosen.length} test{chosen.length > 1 ? 's' : ''} · <strong>{naira(total / 100)}</strong> added to the bill</span>
        <Button type="submit" variant="primary" disabled={busy}>{busy ? 'Sending…' : `Send ${chosen.length > 1 ? `${chosen.length} requests` : 'request'}`}</Button>
      </div>
    </>}
    {error && <p role="alert" className="lab-error">{error}</p>}
  </form>
}

function printDiagnostic(element) {
  element.setAttribute('data-diagnostic-print', '')
  window.addEventListener('afterprint', () => element.removeAttribute('data-diagnostic-print'), { once: true })
  window.print()
}

function ReportBody({ service, report }) {
  const layout = resultLayout(service)
  const values = report.values || {}
  return <>
    {Object.keys(values).length > 0 && <div className="lab-result-table"><table>
      <thead><tr><th>Test</th><th>Result</th><th>Unit</th><th>Reference</th><th>Flag</th></tr></thead>
      <tbody>{Object.entries(values).map(([name, v]) => <tr key={name} className={v.flag ? 'flagged' : ''}>
        <td data-label="Test">{name}</td><td data-label="Result"><strong>{v.value}</strong></td><td data-label="Unit">{v.unit}</td>
        <td data-label="Reference">{v.range}</td><td data-label="Flag">{v.flag}</td>
      </tr>)}</tbody>
    </table></div>}
    {layout.type !== 'table' && layout.fields.map((f) => report[f.key] ? <p key={f.key}><strong>{f.label}</strong> · {report[f.key]}</p> : null)}
    {layout.type === 'table' && layout.extra?.map((f) => report[f.key] ? <p key={f.key}><strong>{f.label}</strong> · {report[f.key]}</p> : null)}
    {report.sensitivity && Object.values(report.sensitivity).some(Boolean) && <div className="lab-sens-print">
      <strong>Sensitivity</strong>
      <ul>{Object.entries(report.sensitivity).filter(([, v]) => v).map(([drug, v]) =>
        <li key={drug}>{drug}: {{ S: 'Sensitive', I: 'Intermediate', R: 'Resistant' }[v]}</li>)}</ul>
    </div>}
    {/* Reports saved before department forms had findings/impression only. */}
    {layout.type === 'table' && report.findings && <p><strong>Findings</strong> · {report.findings}</p>}
    {layout.type === 'table' && report.impression && <p><strong>Impression</strong> · {report.impression}</p>}
    {report.comment && <p><strong>Comment</strong> · {report.comment}</p>}
  </>
}

export function ReleasedDiagnostic({ order, hospital }) {
  const print = useRef(null)
  const release = order.releases.at(-1)
  if (!release) return null
  const { report, signature } = release
  return <article className="diagnostic-print" ref={print}>
    <header>
      <h3>{hospital} · {order.service.name}</h3>
      <p className="text-muted">{order.patientName} · {order.dibiaId} · {order.visitNo}</p>
      <p className="text-muted">Released {new Date(release.releasedAt).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})} · Version {order.releases.length}</p>
    </header>
    <CriticalAlert order={order}/>
    <ReportBody service={order.service} report={report} />
    {release.reason && <p>Amendment · {release.reason}</p>}
    <p className="text-muted">Signed by {signature.name} · {new Date(signature.at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})}</p>
    <Button className="diagnostic-no-print" variant="secondary" onClick={() => printDiagnostic(print.current)}>Print report</Button>
  </article>
}

const fbcLabels = {
  'Red blood cells': 'Red cell count (RBC)', 'White cell count': 'White cell count (WBC)',
  PCV: 'PCV / HCT', Haemoglobin: 'Haemoglobin (Hb)',
}
function ResultEntry({ service, report, setReport, sex }) {
  const {user} = useAuth()
  const viewKey = 'dibia.fbc.grouped.' + user.hospitalId + '.' + user.userId
  const [grouped, setGrouped] = useState(() => localStorage.getItem(viewKey) !== 'flat')
  const layout = resultLayout(service)
  const setValue = (row, value) => {
    setReport((prev) => ({ ...prev, values: { ...prev.values, [row.name]: {
      value, unit: row.unit || '', range: referenceText(row, sex), flag: flagValue(row, value, sex),
    } } }))
  }
  const setField = (key, value) => setReport((prev) => ({ ...prev, [key]: value }))

  if (layout.type === 'table') {
    const film = row=>service.id==='fbc' && manualFilm.includes(row.name)
    const group = row => {
      if (['Red blood cells','Haemoglobin','PCV','MCH','MCHC','MCV','RDW-CV','RDW-SD','Reticulocytes'].includes(row.name)) return 'Red cells & indices'
      if (['White cell count','Neutrophils','Lymphocytes','Monocytes','Eosinophils','Basophils'].includes(row.name)) return 'White cells & differential'
      if (['Platelets','MPV','PDW','Plateletcrit'].includes(row.name)) return 'Platelets & indices'
      return 'Additional measurements'
    }
    const regular = layout.rows.filter(row=>!film(row))
    const renderRow = row=>{
          const v = report.values?.[row.name] || {}
          const flag = flagValue(row, v.value, sex)
          return <div key={row.name} className={`lab-entry-row${flag ? ' flagged' : ''}`}>
            <label htmlFor={`res-${row.name}`}>{service.id === 'fbc' ? fbcLabels[row.name] || row.name : row.name}</label>
            {row.options
              ? <Select id={`res-${row.name}`} value={v.value || ''} onChange={(e) => setValue(row, e.target.value)}>
                  <option value="">—</option>{row.options.map((o) => <option key={o}>{o}</option>)}
                </Select>
              : <Input id={`res-${row.name}`} inputMode="decimal" value={v.value || ''} onChange={(e) => setValue(row, e.target.value)} />}
            <span className="lab-unit">{row.unit || ''}</span>
            <span className="lab-ref">{referenceText(row, sex)}</span>
            <span className="lab-flag">{flag && <Pill tone="failed" dot={false}>{flag}</Pill>}</span>
          </div>
    }
    return <>
      {layout.rows.some(row=>flagValue(row,report.values?.[row.name]?.value,sex)==='CRITICAL') &&
        <strong role="alert" style={{color:'#ad1827'}}>CRITICAL · Check the specimen and units. Repeat the test and notify the clinician immediately.</strong>}
      {service.id==='fbc' && <>
        <p>Required: haemoglobin or PCV, white cell count and platelets.</p>
        {differentialWarning(report.values) && <p role="alert">{differentialWarning(report.values)}</p>}
      </>}
      {service.id === 'fbc' && <button className="fbc-layout" type="button" onClick={()=>{
        localStorage.setItem(viewKey, grouped ? 'flat' : 'grouped')
        setGrouped(!grouped)
      }}>{grouped ? 'Use compact list' : 'Group by cell type'}</button>}
      {service.id === 'fbc' && grouped ? [...new Set(regular.map(group))].map(title=>
        <section className="cell-group" key={title}><h4>{title}</h4>
          <div className="lab-entry">{regular.filter(row=>group(row)===title).map(renderRow)}</div>
        </section>) : <div className="lab-entry">{regular.map(renderRow)}</div>}
      {layout.rows.some(film) && <details><summary>Manual film</summary><div className="lab-entry">{layout.rows.filter(film).map(renderRow)}</div></details>}
      {layout.extra?.map((f) => <Field key={f.key} label={f.label} htmlFor={`res-${f.key}`}>
        <Textarea id={`res-${f.key}`} rows={2} placeholder={f.placeholder} value={report[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} />
      </Field>)}
    </>
  }

  return <>
    <FormGrid>
      {layout.fields.map((f) => <Field key={f.key} label={f.label} htmlFor={`res-${f.key}`} required={f.required} span2={!f.short}>
        {f.options
          ? <Select id={`res-${f.key}`} value={report[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)}>
              <option value="">Choose…</option>{f.options.map((o) => <option key={o}>{o}</option>)}
            </Select>
          : f.short
            ? <Input id={`res-${f.key}`} value={report[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} />
            : <Textarea id={`res-${f.key}`} rows={2} placeholder={f.placeholder} value={report[f.key] || ''} onChange={(e) => setField(f.key, e.target.value)} />}
      </Field>)}
    </FormGrid>
    {layout.type === 'microbiology' && report.culture === 'Growth of' && <fieldset className="lab-sens">
      <legend>Antibiotic sensitivity</legend>
      {MICRO_ANTIBIOTICS.map((drug) => <div key={drug} className="lab-sens-row">
        <span>{drug}</span>
        <div className="lab-sens-opts">
          {['S', 'I', 'R'].map((v) => <label key={v} className={report.sensitivity?.[drug] === v ? `on ${v}` : ''}>
            <input type="radio" name={`sens-${drug}`} checked={report.sensitivity?.[drug] === v}
              onChange={() => setReport((prev) => ({ ...prev, sensitivity: { ...prev.sensitivity, [drug]: v } }))} />{v}
          </label>)}
          {report.sensitivity?.[drug] && <button type="button" className="lab-clear" onClick={() => setReport((prev) => ({ ...prev, sensitivity: { ...prev.sensitivity, [drug]: '' } }))}>Clear</button>}
        </div>
      </div>)}
    </fieldset>}
  </>
}

function OrderDetail({ order, patient, onClose }) {
  const specimenLabel = useRef(null)
  const { user } = useAuth()
  const repo = useRepo()
  const canVerify = user.roles.includes('facility_admin')
  const canWork = canVerify || user.roles.includes('laboratory_technician')
  const [action, setAction] = useState('')
  const [detail, setDetail] = useState('')
  const [channel, setChannel] = useState('')
  const [acknowledgement, setAcknowledgement] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [report, setReport] = useState(order.report || {})
  const [revision, setRevision] = useState(order.revision)
  const actions = diagnosticActions(order)
  const editable = canWork && Object.hasOwn(actions, 'draft')
  const detailTop = useRef(null)
  const resultsTop = useRef(null)
  useEffect(() => {
    const target = editable ? resultsTop.current : detailTop.current
    target?.scrollIntoView({ block: 'start' })
    target?.focus({ preventScroll: true })
  }, [order.id, editable])
  const stale = revision !== order.revision
  const sex = patient?.sex
  const age = patient ? patient.dob ? ageFrom(patient.dob) : (patient.ageAtRegistration ?? patient.age ?? '') : ''
  const fields = requestFields(order.service)
  useRecordView({ recordType: 'lab_report', recordId: order.id, patientId: order.patientId, patientName: order.patientName, label: `lab ${order.service.name}` })

  useEffect(() => {
    if (!editable || stale || busy || JSON.stringify(report) === JSON.stringify(order.report) || !Object.keys(report).length) return undefined
    const timer = setTimeout(async () => {
      try {
        const next = await repo.updateDiagnostic(order.id, revision, 'draft', { report }, user)
        setRevision(next.revision)
      } catch (err) {
        setError(err.message)
      }
    }, 900)
    return () => clearTimeout(timer)
  }, [busy, editable, order.id, order.report, repo, report, revision, stale, user])

  async function apply(nextAction) {
    setBusy(true)
    setError('')
    try {
      const next = await repo.updateDiagnostic(order.id, revision, nextAction, { detail, report, channel, acknowledgement }, user)
      setRevision(next.revision)
      setAction('')
      setDetail('')
      setChannel('')
      setAcknowledgement('')
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const status = statusOf(order)
  return <Card className="mt-3 lab-detail">
    <div ref={detailTop} tabIndex={-1} style={{scrollMarginTop:100}} />
    <CardHead title={order.service.name}><Button variant="quiet" onClick={() => { if (!editable || !Object.keys(report).length || JSON.stringify(order.report) === JSON.stringify(report) || window.confirm('Leave without saving the latest result changes?')) onClose() }}>← Back to worklist</Button></CardHead>
    <div className="lab-detail-top">
      <div>
        <strong>{order.patientName}</strong>
        <div className="text-muted">{[order.dibiaId, order.visitNo, sex && (sex === 'male' ? 'Male' : 'Female'), age !== '' && `${age} yrs`].filter(Boolean).join(' · ')}</div>
      </div>
      <div className="lab-detail-pills">
        <Pill tone={status.tone}>{status.label}</Pill>
        {order.urgency === 'urgent' && <Pill tone="failed">Urgent</Pill>}
        <Pill tone="inactive" dot={false}>{FORM_LABELS[serviceForm(order.service)]}</Pill>
      </div>
    </div>

    {canWork && !editable && (actions.collect || actions.arrive || actions.receive || actions.complete) &&
      <p role="status"><strong>Next · {actions.collect || actions.arrive || actions.receive || actions.complete}</strong>
        {' '}— {actions.complete ? 'Confirm only when finished. Result fields open next.' :
          'Check payment or authorised exemption before proceeding. Result fields open after technical completion.'}</p>}
    <dl className="lab-facts">
      <div><dt>Requested by</dt><dd>{order.clinicianName || [order.referrer?.clinician, order.referrer?.facility].filter(Boolean).join(', ') || (order.source === 'walk-in' ? 'Self-referred (walk-in)' : order.source)}</dd></div>
      <div><dt>Clinical details</dt><dd>{order.question}</dd></div>
      {order.diagnosis && <div><dt>Diagnosis</dt><dd>{order.diagnosis}</dd></div>}
      {fields.filter((f) => order.requestDetails?.[f.key]).map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{order.requestDetails[f.key]}</dd></div>)}
      {!order.requestDetails && order.requestedSpecimen && <div><dt>Requested specimen</dt><dd>{order.requestedSpecimen}</dd></div>}
      {serviceForm(order.service) === 'physiotherapy' && !order.requestDetails?.precautions &&
        <div><dt>Precautions</dt><dd>Nil recorded · not yet checked. Confirm before treatment.</dd></div>}
      <div><dt>Location</dt><dd>{order.location}</dd></div>
      {order.referral && <div><dt>Referred to</dt><dd>{order.referral}</dd></div>}
      {order.accessionId && <div><dt>Accession</dt><dd>{order.accessionId}</dd></div>}
    </dl>

    {order.specimenId && <div className="specimen-label" ref={specimenLabel}>
      <strong>{order.patientName} · {order.dibiaId}</strong>
      <p>Specimen {order.specimenId.slice(0, 8).toUpperCase()}</p>
      <p>{order.service.name} · {order.requestDetails?.specimen || order.requestedSpecimen || ''} · {order.visitNo}</p>
      <Button className="diagnostic-no-print" variant="quiet" onClick={() => printDiagnostic(specimenLabel.current)}>Print specimen label</Button>
    </div>}

    {editable && <div className="lab-results">
      <h4 ref={resultsTop} tabIndex={-1} style={{scrollMarginTop:100}}>Enter results · {order.service.name} · {order.patientName} · {order.dibiaId}</h4>
      <ResultEntry service={order.service} report={report} setReport={setReport} sex={sex} />
      <Field label="Comment" htmlFor="res-comment">
        <Textarea id="res-comment" rows={2} value={report.comment || ''} onChange={(e) => setReport({ ...report, comment: e.target.value })} />
      </Field>
      <p role="status" className="text-muted">{stale ? 'Needs review. Reopen the order.' : JSON.stringify(report) === JSON.stringify(order.report) ? 'Draft saved on this workstation' : 'Saving draft…'}</p>
    </div>}
    {['review', 'signed'].includes(order.status) && order.report && <div className="lab-results">
      <h4>Report for review</h4>
      <ReportBody service={order.service} report={order.report} />
    </div>}
    {error && <p role="alert" className="lab-error">{error}</p>}
    {stale && <p role="alert" className="lab-error">This order changed. Close and reopen it before saving.</p>}
    {action && <form className="lab-action-form" onSubmit={(event) => { event.preventDefault(); apply(action) }}>
      <Field label={({ approveCredit:'Reason for approved credit', refer: 'Referral provider and tracking reference', route: 'Destination location', reject: 'Rejection reason', amend: 'Amendment reason', return: 'Review feedback', cancel: 'Cancellation reason', notify: 'Recipient name and role' })[action]} htmlFor="lab-action-detail" required>
        <Input id="lab-action-detail" required value={detail} onChange={(event) => setDetail(event.target.value)} />
      </Field>
      {action === 'notify' && <>
        <Field label="Channel" htmlFor="lab-channel" required><Input id="lab-channel" required value={channel} onChange={(event) => setChannel(event.target.value)} /></Field>
        <Field label="Acknowledgement and time, if received" htmlFor="lab-ack"><Input id="lab-ack" value={acknowledgement} onChange={(event) => setAcknowledgement(event.target.value)} /></Field>
      </>}
      {action === 'cancel' && <p className="text-muted">This credits the service charge on the visit. Cashier can review any resulting credit.</p>}
      <div className="diagnostic-actions">
        <Button type="submit" variant="primary" disabled={busy || stale}>Confirm {actions[action]?.toLowerCase()}</Button>
        <Button type="button" variant="quiet" onClick={() => setAction('')}>Back</Button>
      </div>
    </form>}
    {canWork && !action && <div className="diagnostic-actions">
      {Object.entries(actions).filter(([key]) => canVerify || !verifyActions.includes(key)).map(([key, label], i) =>
        <Button key={key} variant={key === 'reject' || key === 'cancel' ? 'danger' : i === 0 ? 'primary' : 'secondary'} disabled={busy || stale} onClick={() => {
          if (detailsRequired.includes(key)) {
            setDetail(key === 'refer' ? order.service.referralProvider || '' : '')
            setAction(key)
          }
          else apply(key)
        }}>{key === 'complete' ? label + ' → Enter results' : label}</Button>)}
    </div>}
    {!canVerify && ['review', 'signed'].includes(order.status) && <p className="text-muted">A senior scientist or pathologist signs and releases this report.</p>}
    <ReleasedDiagnostic order={order} hospital={user.hospitalName} />
    {order.visitId && <ResultMedia visitId={order.visitId} orderId={order.id}
      editable={user.roles.includes('laboratory_technician') && order.status !== 'cancelled'} />}
    {(order.notifications || []).map((notice, index) => <p key={index}>Critical result, version {notice.version} · {notice.recipient} · {notice.channel} · {new Date(notice.at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})} · {notice.acknowledgement || 'Awaiting acknowledgement'}</p>)}
    <details className="mt-3"><summary>Order history</summary>
      {order.history.map((item, index) => <p key={index} className="text-muted">{new Date(item.at).toLocaleString('en-NG',{timeZone:'Africa/Lagos'})} · {item.name} · {item.action} {item.detail && `· ${item.detail}`}</p>)}
    </details>
  </Card>
}

// Patient who has not been registered here: name, sex, age and who sent them.
function WalkInIntake({ patients, visits, onReady }) {
  const repo = useRepo()
  const { user } = useAuth()
  const [mode, setMode] = useState('new')
  const [find, setFind] = useState('')
  const [form, setForm, draftPrompt, clearDraft] = useIntakeDraft('lab', { firstName: '', otherNames: '', surname: '', sex: '', dob: '', age: '', phone: '', clinician: '', facility: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const term = find.trim().toLowerCase()
  const matches = patientMatches(patients, find)
  const similar = patientMatches(patients, [form.firstName, form.surname].join(' '))

  async function register(patient) {
    setBusy(true)
    setError('')
    try {
      const open = !patient ? null : (visits || []).find((v) => v.patientId === patient.id && v.status !== 'closed')
      if (open) return onReady(open, open.labOnly ? 'walk-in' : 'external')
      const { visit } = await repo.registerLabWalkIn({
        patient: patient || form,
        referrer: { clinician: form.clinician, facility: form.facility },
        actor: user,
      })
      if (!patient) clearDraft()
      onReady(visit, visit.source)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="lab-intake">
    <div className="lab-depts" role="tablist" aria-label="Patient">
      <button type="button" role="tab" aria-selected={mode === 'new'} className={mode === 'new' ? 'on' : ''} onClick={() => setMode('new')}>New to this hospital</button>
      <button type="button" role="tab" aria-selected={mode === 'find'} className={mode === 'find' ? 'on' : ''} onClick={() => setMode('find')}>Already registered</button>
    </div>
    {mode === 'find' ? <>
      <Field label="Find patient" htmlFor="lab-find" hint="Name, Dibia ID or phone">
        <Input id="lab-find" value={find} onChange={(e) => setFind(e.target.value)} />
      </Field>
      <div className="lab-matches">
        {matches.map((p) => <button key={p.id} type="button" disabled={busy} onClick={() => register(p)}>
          <strong>{p.fullName}</strong><span className="text-muted">{p.dibiaId}{p.phone && ` · ${p.phone}`}</span>
        </button>)}
        {term.length >= 2 && !matches.length && <p className="text-muted">No match. Use “New to this hospital”.</p>}
      </div>
    </> : <form onSubmit={(e) => { e.preventDefault(); register(null) }}>
      <FormGrid>
        {draftPrompt}
        <Field label="First name" htmlFor="wi-first" required><Input id="wi-first" value={form.firstName} onChange={set('firstName')} /></Field>
        <Field label="Surname" htmlFor="wi-surname" required><Input id="wi-surname" value={form.surname} onChange={set('surname')} /></Field>
        <Field label="Other names (optional)" htmlFor="wi-other"><Input id="wi-other" value={form.otherNames} onChange={set('otherNames')} /></Field>
        {similar.length > 0 && <div className="lab-matches">
          <strong>Already registered? Check the ID before selecting.</strong>
          {similar.map(p => <button type="button" key={p.id} disabled={busy} onClick={() => register(p)}>{p.fullName} · {p.dibiaId} · {p.dob || p.phone}</button>)}
        </div>}
        <Field label="Sex" htmlFor="wi-sex" required hint="Reference ranges depend on it">
          <Select id="wi-sex" value={form.sex} onChange={set('sex')}><option value="">Choose…</option><option value="female">Female</option><option value="male">Male</option></Select>
        </Field>
        <ContactFields id="wi-phone" form={form} set={set} />
        <Field label="Date of birth" htmlFor="wi-dob"><Input id="wi-dob" type="date" value={form.dob} onChange={set('dob')} /></Field>
        <Field label="Or age (years)" htmlFor="wi-age"><Input id="wi-age" inputMode="numeric" value={form.age} onChange={set('age')} disabled={Boolean(form.dob)} /></Field>
        <Field label="Referring doctor" htmlFor="wi-doc" hint="Blank if self-referred"><StaffName id="wi-doc" value={form.clinician} onChange={set('clinician')} /></Field>
        <Field label="Referring facility" htmlFor="wi-fac"><FacilityName id="wi-fac" value={form.facility} onChange={set('facility')} /></Field>
      </FormGrid>
      <div className="diagnostic-actions"><Button type="submit" variant="primary" disabled={busy}>Choose tests →</Button><span className="text-muted">Result entry follows collection or study completion.</span></div>
    </form>}
    {error && <p role="alert" className="lab-error">{error}</p>}
  </div>
}

function CatalogueSettings() {
  const repo = useRepo()
  const { user } = useAuth()
  const admin=user.roles.includes('facility_admin')
  const {data:staff}=useLiveQuery(()=>admin ? repo.list('staff') : [],[repo,admin])
  const services = useDiagnosticCatalogue().filter(s=>admin || s.labHeadId===user.userId)
  const [selected, setSelected] = useState('')
  const [message, setMessage] = useState('')
  const service = services.find((item) => item.id === selected)

  async function save(event) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const id = service?.id || uuid()
    const priceKobo = Math.round(Number(form.get('price')) * 100)
    if (!Number.isSafeInteger(priceKobo) || priceKobo < 0 || repo.hospitalId !== user.hospitalId) {
      setMessage('Check the amount and hospital before saving.')
      return
    }
    try {
      const kind = form.get('kind')
      const components = [...new Set(form.get('components').split(',').map((item) => item.trim()).filter(Boolean))]
      if (kind === 'specimen' && !components.length && !service?.fields?.length) throw new Error('Enter at least one result component.')
      const keepFields = service?.fields && components.join() === service.fields.map((row) => row.name).join()
      const fields=keepFields ? service.fields.map((row,index)=>{
        if(row.options)return row
        const number=key=>form.get(key)?.trim() ? Number(form.get(key)) : null
        const criticalLow=number('low'+index),criticalHigh=number('high'+index)
        if(criticalLow!=null && criticalHigh!=null && criticalLow>=criticalHigh)throw Error('Check critical limits.')
        return {...row,criticalLow,criticalHigh}
      }) : undefined
      await repo.saveDiagnosticService({
        id: `${user.hospitalId}:${id}`, serviceId: id, name: form.get('name').trim(),
        kind, form: form.get('form'), components: kind === 'specimen' ? components : [],
        labHeadId:admin ? form.get('labHeadId') : service.labHeadId, fields, escalationMinutes:Number(form.get("escalation")) || 30,
        area: form.get('area').trim(), synonyms: form.get('synonyms'),
        location: form.get('location').trim(), instructions: form.get('instructions'),
        turnaroundMinutes: Number(form.get('turnaround')) || null,
        referralProvider: form.get('provider').trim(), active: form.has('active'), priceKobo,
      }, user)
      setMessage('Catalogue saved on this workstation.')
      setSelected(id)
    } catch (err) {
      setMessage(err.message)
    }
  }

  if(!admin && !services.length)return null
  return <Card className="mt-3"><details><summary>Manage test catalogue and prices</summary>
    <Field label="Test" htmlFor="cat-pick" className="mt-2">
      <Select id="cat-pick" value={selected} onChange={(event) => { setSelected(event.target.value); setMessage('') }}>
        <option value="">{admin?'Add a test':'Select assigned test'}</option>
        {services.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </Select>
    </Field>
    <form className="diagnostic-form" key={selected} onSubmit={save}>
      {admin && <label>Head of laboratory<select name="labHeadId" defaultValue={service?.labHeadId || ''}><option value="">Unassigned</option>{staff?.filter(s=>s.active!==false).map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>}
      <details><summary>Critical limits and escalation</summary>
        <label>Escalate after minutes <input type="number" min="1" required name="escalation" defaultValue={service?.escalationMinutes || 30}/></label>
        {service?.fields?.map((row,i)=>!row.options && <div key={row.name}>{row.name} {row.unit}
          <label> Below <input type="number" step="any" name={'low'+i} defaultValue={row.criticalLow ?? (row.name==='Haemoglobin'?7:'')}/></label>
          <label> Above <input type="number" step="any" name={'high'+i} defaultValue={row.criticalHigh ?? ''}/></label>
        </div>)}
      </details>
      <div className="diagnostic-fields">
        <label>Test name<input name="name" required defaultValue={service?.name} /></label>
        <label>Department<select name="form" defaultValue={service ? serviceForm(service) : 'haematology'}>
          {Object.entries(FORM_LABELS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select></label>
        <label>Section shown on bills<input name="area" required defaultValue={service?.area} /></label>
        <label>Aliases<input name="synonyms" defaultValue={service?.synonyms} /></label>
        <label>Report type<select name="kind" defaultValue={service?.kind || 'specimen'}>
          <option value="specimen">Structured laboratory</option><option value="pathology">Narrative pathology</option><option value="study">Imaging or other study</option>
        </select></label>
        <label>Result rows, comma-separated<input name="components" defaultValue={service?.components?.join(', ')} /></label>
        <label>Price in naira<input name="price" type="number" required min="0" step=".01" defaultValue={(service?.priceKobo || 0) / 100} /></label>
        <label>Default location<input name="location" defaultValue={service?.location} placeholder="Shared Diagnostics desk" /></label>
        <label>Turnaround target in minutes<input name="turnaround" type="number" min="1" defaultValue={service?.turnaroundMinutes} /></label>
        <label>Referral provider<input name="provider" defaultValue={service?.referralProvider} /></label>
      </div>
      <label>Facility instructions<textarea name="instructions" defaultValue={service?.instructions} /></label>
      <label><span><input style={{ width: 'auto' }} name="active" type="checkbox" defaultChecked={service?.active !== false} /> Accept new orders</span></label>
      <Button type="submit">Save test</Button>
    </form>
    {message && <p role="status">{message}</p>}
  </details></Card>
}

export default function DiagnosticsPage() {
  const repo = useRepo()
  const { user } = useAuth()
  const { config } = useHospital()
  const { data: orders } = useLiveQuery(() => repo.list('diagnostic_orders'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: patients } = useLiveQuery(() => repo.list('patients'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])
  const [selected, setSelected] = useState('')
  const [filter, setFilter] = useState('open')
  const [department, setDepartment] = useState('')
  const [location, setLocation] = useState('')
  const [intake, setIntake] = useState(null) // null | 'patient' | { visit, source }
  const [notice, setNotice] = useState('')
  const canIntake = user.roles.some((role) => ['facility_admin', 'laboratory_technician'].includes(role))
  usePageHeader({ title: 'Laboratory and diagnostics', subtitle: 'Requests, specimens, results and reports' }, [])

  if (user.permDenies?.includes('clinical.workspace') || !canIntake) return <Card>Diagnostics preview access required.</Card>
  const all = orders || []
  const visitMap = new Map((visits || []).map((visit) => [visit.id, visit]))
  const patientMap = new Map((patients || []).map((p) => [p.id, p]))
  const active = FILTERS.find((f) => f.key === filter)
  const scoped = all.filter(order => (!department || serviceForm(order.service) === department) &&
    (!location || order.location === location))
  const visible = scoped.filter(active.test)
    .sort((a, b) => Number(a.status === 'released') - Number(b.status === 'released') ||
      Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent') || a.createdAt.localeCompare(b.createdAt))
  const order = all.find((item) => item.id === selected)
  const count = (key) => scoped.filter(FILTERS.find((f) => f.key === key).test).length
  const locations = [...new Set(all.map((item) => item.location))]
  // Walk-ins Reception sent straight to the lab that have no request yet.
  const fromReception = (visits || []).filter((v) => v.labOnly && v.sentFromReception && v.status !== 'closed' && !all.some((o) => o.visitId === v.id))
    .sort((a, b) => a.openedAt.localeCompare(b.openedAt))

  return <>
    {all.filter(o=>criticalStatus(o)?.acknowledged===false).map(o=><button type="button" key={o.id} onClick={()=>setSelected(o.id)}>{o.visitNo} · <CriticalAlert order={o}/></button>)}
    <RequestsInbox blood/>
    <nav className="lab-lanes" aria-label="Jump to worklist">
      {FILTERS.filter(f=>['collect','processing','results','review','released'].includes(f.key)).map(f=>
        <button key={f.key} type="button" aria-pressed={filter === f.key} onClick={()=>{
          setFilter(f.key)
          document.getElementById('lab-worklist')?.scrollIntoView({block:'start'})
        }}>
          <span>{f.label}</span><strong>{count(f.key)}</strong>
        </button>)}
    </nav>

    <Card className="mt-3">
      <CardHead title="New lab request">
        {!intake && <Button variant="primary" onClick={() => { setSelected(''); setIntake('patient'); setNotice('') }}>Walk-in or outside patient</Button>}
        {intake && <Button variant="quiet" onClick={() => setIntake(null)}>← Back to worklist</Button>}
      </CardHead>
      {!intake && fromReception.length > 0 && <div className="lab-from-reception">
        <h4>Sent from Reception <span className="text-muted">· {fromReception.length}</span></h4>
        {fromReception.map((v) => <div key={v.id} className="lab-reception-row">
          <span className="grow"><strong>{v.patientName}</strong><span className="text-muted">{v.dibiaId} · {relativeTime(v.openedAt)}{v.referrer?.clinician || v.referrer?.facility ? ` · from ${[v.referrer.clinician, v.referrer.facility].filter(Boolean).join(', ')}` : ' · self-referred'}</span></span>
          <Button variant="primary" size="sm" onClick={() => { setNotice(''); setIntake({ visit: v, source: v.source === 'external' ? 'external' : 'walk-in' }) }}>Fill request slip</Button>
        </div>)}
      </div>}
      {!intake && <p className="text-muted">For patients who come straight to the lab, with or without a referral slip. Doctors here order from the consultation. {notice && <strong className="lab-ok">{notice}</strong>}</p>}
      {intake === 'patient' && <WalkInIntake patients={patients} visits={visits} onReady={(visit, source) => setIntake({ visit, source: source === 'external' ? 'external' : 'walk-in' })} />}
      {intake?.visit && <DiagnosticOrderForm key={intake.visit.id} visit={intake.visit} source={intake.source} onCreated={(last, created) => {
        setIntake(null)
        setFilter('open')
        setSelected(last.id)
        setNotice(`${created.length} request${created.length > 1 ? 's' : ''} sent. The patient pays at the Cashier.`)
      }} />}
    </Card>

    <Card className="mt-3">
      <div id="lab-worklist" style={{scrollMarginTop:100}} />
      <CardHead title="Worklist"><Link to={`/${user.hospitalSlug}/cashier`}>Open Cashier</Link></CardHead>
      <div className="lab-toolbar">
        <div className="lab-filters" role="tablist" aria-label="Filter orders">
          {FILTERS.map((f) => <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} className={filter === f.key ? 'on' : ''} onClick={() => setFilter(f.key)}>
            {f.label}<span>{count(f.key)}</span>
          </button>)}
        </div>
        <Select aria-label="Laboratory department" value={department} onChange={event => setDepartment(event.target.value)}>
          <option value="">All departments</option>
          {Object.entries(FORM_LABELS).map(([key,label]) => <option key={key} value={key}>{label}</option>)}
        </Select>
        {(department || location) && <Button variant="quiet" onClick={() => {setLocation(''); setDepartment('')}}>Clear filters</Button>}
        {locations.length > 1 && <Select aria-label="Location" value={location} onChange={(event) => setLocation(event.target.value)}>
          <option value="">All locations</option>
          {locations.map((item) => <option key={item}>{item}</option>)}
        </Select>}
      </div>
      {!visible.length ? <EmptyState icon="activity" title={department || location ? 'No requests match these filters' : filter === 'open' ? 'Nothing waiting in the lab' : 'No orders here'} /> :
        <ul className="lab-worklist">{visible.map((item) => {
          const visit = visitMap.get(item.visitId)
          const balance = visit ? settlement(visit, (payments || []).filter((entry) => entry.visitId === visit.id), config).balance : null
          const st = statusOf(item)
          const late = item.status !== 'released' && item.service.turnaroundMinutes && Date.now() - Date.parse(item.createdAt) > item.service.turnaroundMinutes * 60000
          return <li key={item.id}>
            <button type="button" className={`lab-row${selected === item.id ? ' on' : ''}`} onClick={() => setSelected(item.id)}>
              <span className="lab-row-who"><strong>{item.patientName}</strong><span className="text-muted">{item.dibiaId}</span></span>
              <span className="lab-row-test"><CriticalAlert order={item}/>{item.service.name}<span className="text-muted">{FORM_LABELS[serviceForm(item.service)]} · {item.clinicianName || item.referrer?.facility || (item.source === 'walk-in' ? 'Walk-in' : 'Outside request')}</span></span>
              <span className="lab-row-time">{item.urgency === 'urgent' && <Pill tone="failed" dot={false}>Urgent</Pill>} {relativeTime(item.createdAt)}{late && <strong className="lab-late"> · late</strong>}</span>
              <span className="lab-row-bal">{balance == null ? '—' : balance > 0 ? <span className="lab-owing">{naira(balance)} owing</span> : 'Paid'}</span>
              <span className="lab-row-st"><Pill tone={st.tone}>{st.label}</Pill></span>
            </button>
          </li>
        })}</ul>}
    </Card>
    {order && <OrderDetail key={order.id} order={order} patient={patientMap.get(order.patientId)} onClose={() => {
      setSelected('')
      document.getElementById('lab-worklist')?.scrollIntoView({block:'start'})
    }} />}
    <CatalogueSettings />
  </>
}
