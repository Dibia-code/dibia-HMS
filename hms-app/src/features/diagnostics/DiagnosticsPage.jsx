import { PERM } from '@/auth/permissions'
import ClinicalInbox from '@/features/doctor/ClinicalInbox'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { Button, Card, CardHead, usePageHeader } from '@/components'
import { diagnosticActions, diagnosticServices } from '@/lib/diagnostics'
import { settlement } from '@/lib/billing'
import { naira, relativeTime } from '@/lib/format'
import { uuid } from '@/lib/id'
import './diagnostics.css'

const detailsRequired = ['reject', 'refer', 'route', 'amend', 'return', 'cancel', 'notify']

function useDiagnosticCatalogue() {
  const repo = useRepo()
  const { data } = useLiveQuery(() => repo.list('diagnostic_services'), [repo])
  const services = new Map(diagnosticServices.map((service) => [service.id, service]))
  for (const row of data || []) services.set(row.serviceId, { ...row, id: row.serviceId })
  return [...services.values()]
}

export function DiagnosticOrderForm({ visit, encounterId, source = 'clinical', onCreated }) {
  const { user } = useAuth()
  const repo = useRepo()
  const services = useDiagnosticCatalogue()
  const [search, setSearch] = useState('')
  const [serviceId, setServiceId] = useState('')
  const [urgency, setUrgency] = useState(visit.route?.emergency ? 'urgent' : 'routine')
  const [question, setQuestion] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [specimen, setSpecimen] = useState('')
  const [id] = useState(uuid)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const service = services.find((item) => item.id === serviceId && item.active !== false)
  const matching = services.filter((item) => item.active !== false && (
    item.id === serviceId || [item.name, item.synonyms, item.area].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  ))

  async function submit(event) {
    event.preventDefault()
    if (!service || busy) return
    setBusy(true)
    setError('')
    try {
      const order = await repo.orderDiagnostic({ id, visitId: visit.id, encounterId, serviceId: service.id, actor: user, urgency, question, diagnosis, specimen: service.kind === 'specimen' ? specimen : '', source })
      onCreated(order)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return <form className="diagnostic-form" onSubmit={submit}>
    <strong>{visit.patientName} · {visit.dibiaId} · {visit.visitNo}</strong>
    <label>Search services<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="FBC, chest X-ray, ECG…" /></label>
    <label>Service<select required value={serviceId} onChange={(event) => setServiceId(event.target.value)}>
      <option value="">Choose a service</option>
      {matching.map((item) => <option key={item.id} value={item.id}>{item.name} · {naira(item.priceKobo / 100)}</option>)}
    </select></label>
    {service?.instructions && <p>{service.instructions}</p>}
    <label>Priority<select value={urgency} onChange={(event) => setUrgency(event.target.value)}><option value="routine">Routine</option><option value="urgent">Urgent</option></select></label>
    <label>{source === 'clinical' ? 'Clinical question and relevant context' : 'Referral source and reason for request'}
      <textarea required value={question} onChange={(event) => setQuestion(event.target.value)} />
    </label>
    <label>Provisional diagnosis (if known)
      <input value={diagnosis} maxLength={240} onChange={(event) => setDiagnosis(event.target.value)} />
    </label>
    {service?.kind === 'specimen' && <label>Requested specimen or collection site (if known)
      <input value={specimen} maxLength={160} onChange={(event) => setSpecimen(event.target.value)} />
    </label>}
    {error && <p role="alert">{error}</p>}
    <Button type="submit" disabled={busy}>Send to Diagnostics</Button>
  </form>
}

function printDiagnostic(element) {
  element.setAttribute('data-diagnostic-print', '')
  window.addEventListener('afterprint', () => element.removeAttribute('data-diagnostic-print'), { once: true })
  window.print()
}

export function ReleasedDiagnostic({ order, hospital }) {
  const print = useRef(null)
  const release = order.releases.at(-1)
  if (!release) return null
  const { report, signature } = release
  return <article className="diagnostic-print" ref={print}>
    <h3>{hospital} · {order.service.name}</h3>
    <p>{order.patientName} · {order.dibiaId} · {order.visitNo}</p>
    <p>Order {order.id} · Released {new Date(release.releasedAt).toLocaleString('en-NG')} · Version {order.releases.length}</p>
    {Object.entries(report.values || {}).map(([name, value]) => <p key={name}>{name} · {value.value} {value.unit} {value.range && `· Reference ${value.range}`} {value.flag && `· ${value.flag}`}</p>)}
    {report.findings && <p><strong>Findings</strong> {report.findings}</p>}
    {report.impression && <p><strong>Impression</strong> {report.impression}</p>}
    {report.comment && <p>{report.comment}</p>}
    {release.reason && <p>Amendment · {release.reason}</p>}
    <p>Signed by {signature.name} · {new Date(signature.at).toLocaleString('en-NG')}</p>
    <Button className="diagnostic-no-print" variant="secondary" onClick={() => printDiagnostic(print.current)}>Print report</Button>
  </article>
}

function OrderDetail({ order, onClose }) {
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
  const stale = revision !== order.revision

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

  function updateValue(name, key, value) {
    setReport((previous) => ({ ...previous, values: { ...previous.values, [name]: { ...previous.values?.[name], [key]: value } } }))
  }

  return <Card className="mt-3">
    <CardHead title={order.service.name}><Button variant="quiet" onClick={onClose}>Close order</Button></CardHead>
    <p><strong>{order.patientName}</strong> · {order.dibiaId} · {order.visitNo}</p>
    <p>{order.urgency} · {order.location} · {order.status} · Order {order.id}</p>
    <p>{order.clinicianName || order.source} · {order.question}</p>
    {order.diagnosis && <p><strong>Provisional diagnosis</strong> · {order.diagnosis}</p>}
    {order.requestedSpecimen && <p><strong>Requested specimen</strong> · {order.requestedSpecimen}</p>}
    {order.referral && <p>Referral · {order.referral}</p>}
    {order.specimenId && <div className="specimen-label" ref={specimenLabel}><strong>{order.patientName} · {order.dibiaId}</strong><p>Specimen {order.specimenId}</p><p>{order.service.name} · {order.visitNo}</p><Button className="diagnostic-no-print" variant="quiet" onClick={() => printDiagnostic(specimenLabel.current)}>Print specimen label</Button></div>}
    {order.accessionId && <p>Accession {order.accessionId}</p>}
    {editable && <div className="diagnostic-form">
      {order.service.components?.length ? order.service.components.map((name) => <fieldset key={name}>
        <legend>{name}</legend>
        <div className="diagnostic-fields">
          {Object.entries({ value: 'Result', unit: 'Unit', range: 'Reference range', flag: 'Flag' }).map(([key, label]) =>
            <label key={key}>{label}<input value={report.values?.[name]?.[key] || ''} onChange={(event) => updateValue(name, key, event.target.value)} /></label>)}
        </div>
      </fieldset>) : ['findings', 'impression'].map((key) =>
        <label key={key}>{key === 'findings' ? 'Findings' : 'Impression'}<textarea value={report[key] || ''} onChange={(event) => setReport({ ...report, [key]: event.target.value })} /></label>)}
      <label>Comments<textarea value={report.comment || ''} onChange={(event) => setReport({ ...report, comment: event.target.value })} /></label>
      <p role="status">{stale ? 'Needs review. Reopen the order.' : JSON.stringify(report) === JSON.stringify(order.report) ? 'Draft saved on this workstation' : 'Draft changes waiting to save'}</p>
    </div>}
    {['review', 'signed'].includes(order.status) && <div>
      <h4>Report for review</h4>
      {Object.entries(order.report.values || {}).map(([name, value]) => <p key={name}>{name} · {value.value} {value.unit} {value.range} {value.flag}</p>)}
      <p>{order.report.findings}</p><p>{order.report.impression}</p><p>{order.report.comment}</p>
    </div>}
    {error && <p role="alert">{error}</p>}
    {stale && <p role="alert">This order changed. Close and reopen it before saving.</p>}
    {action && <form className="diagnostic-form" onSubmit={(event) => { event.preventDefault(); apply(action) }}>
      <label>{({ refer: 'Referral provider and tracking reference', route: 'Destination location', reject: 'Rejection reason', amend: 'Amendment reason', return: 'Review feedback', cancel: 'Cancellation reason', notify: 'Recipient name and role' })[action]}
        <input required value={detail} onChange={(event) => setDetail(event.target.value)} /></label>
      {action === 'notify' && <>
        <label>Channel<input required value={channel} onChange={(event) => setChannel(event.target.value)} /></label>
        <label>Acknowledgement and time, if received<input value={acknowledgement} onChange={(event) => setAcknowledgement(event.target.value)} /></label>
      </>}
      {action === 'cancel' && <p>This credits the service charge on the visit. Cashier can review any resulting credit.</p>}
      <Button type="submit" disabled={busy || stale}>Confirm {actions[action]?.toLowerCase()}</Button>
      <Button type="button" variant="quiet" onClick={() => setAction('')}>Back</Button>
    </form>}
    {canWork && !action && <div className="diagnostic-actions">
      {Object.entries(actions).filter(([key]) => canVerify || key !== 'cancel').map(([key, label]) =>
        <Button key={key} variant={key === 'reject' ? 'danger' : 'secondary'} disabled={busy || stale} onClick={() => {
          if (detailsRequired.includes(key)) {
            setDetail(key === 'refer' ? order.service.referralProvider || '' : '')
            setAction(key)
          }
          else apply(key)
        }}>{label}</Button>)}
    </div>}
    <ReleasedDiagnostic order={order} hospital={user.hospitalName} />
    {(order.notifications || []).map((notice, index) => <p key={index}>Critical result, version {notice.version} · {notice.recipient} · {notice.channel} · {new Date(notice.at).toLocaleString('en-NG')} · {notice.acknowledgement || 'Awaiting acknowledgement'}</p>)}
    <details className="mt-3"><summary>Order history</summary>
      {order.history.map((item, index) => <p key={index}>{new Date(item.at).toLocaleString('en-NG')} · {item.name} · {item.action} {item.detail && `· ${item.detail}`}</p>)}
    </details>
  </Card>
}

function CatalogueSettings() {
  const repo = useRepo()
  const { user } = useAuth()
  const services = useDiagnosticCatalogue()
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
      if (kind === 'specimen' && !components.length) throw new Error('Enter at least one result component.')
      await repo.saveDiagnosticService({
        id: `${user.hospitalId}:${id}`, serviceId: id, name: form.get('name').trim(),
        kind, components: kind === 'specimen' ? components : [],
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

  return <Card className="mt-3"><details><summary>Manage service catalogue</summary>
    <label>Service <select value={selected} onChange={(event) => { setSelected(event.target.value); setMessage('') }}>
      <option value="">Add a service</option>
      {services.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select></label>
    <form className="diagnostic-form" key={selected} onSubmit={save}>
      <div className="diagnostic-fields">
        <label>Service name<input name="name" required defaultValue={service?.name} /></label>
        <label>Service area<input name="area" required defaultValue={service?.area} /></label>
        <label>Aliases<input name="synonyms" defaultValue={service?.synonyms} /></label>
        <label>Report type<select name="kind" defaultValue={service?.kind || 'specimen'}>
          <option value="specimen">Structured laboratory</option><option value="pathology">Narrative pathology</option><option value="study">Imaging or other study</option>
        </select></label>
        <label>Result components, comma-separated<input name="components" defaultValue={service?.components?.join(', ')} /></label>
        <label>Price in naira<input name="price" type="number" required min="0" step=".01" defaultValue={(service?.priceKobo || 0) / 100} /></label>
        <label>Default location<input name="location" defaultValue={service?.location} placeholder="Shared Diagnostics desk" /></label>
        <label>Turnaround target in minutes<input name="turnaround" type="number" min="1" defaultValue={service?.turnaroundMinutes} /></label>
        <label>Referral provider<input name="provider" defaultValue={service?.referralProvider} /></label>
      </div>
      <label>Facility instructions<textarea name="instructions" defaultValue={service?.instructions} /></label>
      <label><span><input style={{ width: 'auto' }} name="active" type="checkbox" defaultChecked={service?.active !== false} /> Accept new orders</span></label>
      <Button type="submit">Save service</Button>
    </form>
    {message && <p role="status">{message}</p>}
  </details></Card>
}

export default function DiagnosticsPage() {
  const repo = useRepo()
  const { user, can } = useAuth()
  const { config } = useHospital()
  const { data: orders } = useLiveQuery(() => repo.list('diagnostic_orders'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: payments } = useLiveQuery(() => repo.list('payments'), [repo])
  const [selected, setSelected] = useState('')
  const [location, setLocation] = useState('')
  const [intakeVisit, setIntakeVisit] = useState('')
  const [source, setSource] = useState('walk-in')
  const canIntake = user.roles.some((role) => ['facility_admin', 'laboratory_technician'].includes(role))
  usePageHeader({ title: 'Diagnostics', subtitle: 'Laboratory, imaging and referred services' }, [])

  if (user.hospitalId !== 'hosp_demo' || !canIntake) return <Card>Diagnostics preview access required.</Card>
  const all = orders || []
  const visitMap = new Map((visits || []).map((visit) => [visit.id, visit]))
  const active = all.filter((order) => !['released', 'cancelled'].includes(order.status))
  const visible = all.filter((order) => !location || order.location === location)
    .sort((a, b) => Number(a.status === 'released') - Number(b.status === 'released') ||
      Number(b.urgency === 'urgent') - Number(a.urgency === 'urgent') || a.createdAt.localeCompare(b.createdAt))
  const order = all.find((item) => item.id === selected)
  return <>
    <Card>
      <CardHead title="Diagnostics worklist">{can(PERM.BILLING_COLLECT) && <Link to={`/${user.hospitalSlug}/cashier`}>Open Cashier</Link>}</CardHead>
      <p className="text-muted">Fictional hospital · Saved on this workstation</p>
      <p>{active.length} pending · {all.filter((item) => item.status === 'released').length} released · {all.filter((item) => item.status === 'rejected').length} awaiting recollection · {all.filter((item) => item.referral).length} referred</p>
      <label>Location <select value={location} onChange={(event) => setLocation(event.target.value)}>
        <option value="">All locations</option>
        {[...new Set(all.map((item) => item.location))].map((item) => <option key={item}>{item}</option>)}
      </select></label>
      <div className="diagnostic-table"><table><thead><tr><th>Patient / visit</th><th>Service</th><th>Priority / waiting</th><th>Location</th><th>Visit balance</th><th>Order status</th></tr></thead>
        <tbody>{visible.map((item) => {
          const visit = visitMap.get(item.visitId)
          const balance = visit ? settlement(visit, (payments || []).filter((entry) => entry.visitId === visit.id), config).balance : null
          return <tr key={item.id}>
            <td>{item.patientName}<br />{item.dibiaId} · {item.visitNo}</td>
            <td>{item.service.name}</td><td>{item.urgency} · {relativeTime(item.createdAt)}
              {item.status !== 'released' && item.service.turnaroundMinutes && Date.now() - Date.parse(item.createdAt) > item.service.turnaroundMinutes * 60000 && <strong> · Target exceeded</strong>}
            </td><td>{item.location}</td>
            <td>{balance == null ? 'Unavailable' : naira(balance)}</td>
            <td><Button variant="secondary" onClick={() => setSelected(item.id)}>{item.status.replaceAll('_', ' ')}</Button></td>
          </tr>
        })}</tbody>
      </table></div>
      {!visible.length && <p>No orders at this location.</p>}
    </Card>
    {order && <OrderDetail key={order.id} order={order} onClose={() => setSelected('')} />}
    <Card className="mt-3">
      <CardHead title="Walk-in and external requests" />
      <div className="diagnostic-form">
        <label>Registered visit<select value={intakeVisit} onChange={(event) => setIntakeVisit(event.target.value)}>
          <option value="">Choose an open visit</option>
          {(visits || []).filter((visit) => visit.status !== 'closed').map((visit) => <option key={visit.id} value={visit.id}>{visit.patientName} · {visit.visitNo}</option>)}
        </select></label>
        <label>Request source<select value={source} onChange={(event) => setSource(event.target.value)}><option value="walk-in">Walk-in</option><option value="external">External referral</option></select></label>
      </div>
      {visitMap.has(intakeVisit) && <DiagnosticOrderForm key={intakeVisit} visit={visitMap.get(intakeVisit)} source={source} onCreated={(created) => {
        setIntakeVisit('')
        setSelected(created.id)
      }} />}
    </Card>
    {user.roles.includes('laboratory_technician') && (visits || []).some((visit) => visit.clinical?.orders?.length) && (
      <Card className="mt-3"><details><summary>Earlier investigation requests</summary>
        <ClinicalInbox laboratory inline />
      </details></Card>
    )}
    {user.roles.includes('facility_admin') && <CatalogueSettings />}
  </>
}
