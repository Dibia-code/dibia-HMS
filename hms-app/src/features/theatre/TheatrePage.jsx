import WorklistFinder from '@/components/WorklistFinder'
import StaffName from '@/components/StaffName'
import { useMemo, useState } from 'react'
import { ScribeButton } from '@/features/clinical-assist/VoiceScribe'
import NoteField from '@/features/clinical-assist/NoteField'
import { OP_NOTE_SCRIBE_FIELDS } from '@/lib/scribe'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useRecordView } from '@/hooks/useRecordView'
import { usePageHeader, Button, Card, CardHead, EmptyState, Field, FormGrid, Input, Modal, Pill, Select, Textarea, useToast } from '@/components'
import { formatDateTime, naira } from '@/lib/format'
import {
  ANAESTHESIA, COUNT_ITEMS, MILESTONES, PRE_OP_CHECKS, STAGES, STAGE_LABEL, URGENCY, WHO_CHECKS,
  aldreteTotal, checklistCount, durations, formatMinutes, milestoneTime, nextMilestone, nextStage, stageBlockers, stageGuide, surgeryReminders,
} from '@/lib/surgery'
import './theatre.css'

const TONE = { booked: 'info', pre_op: 'pending', in_theatre: 'critical', recovery: 'pending', completed: 'active', cancelled: 'inactive' }
const QUICK_EVENTS = ['Antibiotic given', 'Tourniquet on', 'Tourniquet off', 'Blood transfused', 'Specimen sent to lab', 'Drain inserted', 'Complication', 'Surgeon changed']
const localInput = (ms) => new Date(ms + 3600000).toISOString().slice(0, 16)
const fromLocal = (value) => (value ? new Date(`${value}:00+01:00`).toISOString() : '')

function useActor() {
  const { user } = useAuth()
  return { userId: user.userId, name: user.name }
}

function BookingModal({ onClose, onBooked }) {
  const repo = useRepo()
  const toast = useToast()
  const actor = useActor()
  const { data: patients } = useLiveQuery(() => repo.list('patients'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const doctors = (staff || []).filter((s) => s.active !== false && s.profession === 'doctor')
  const [query, setQuery] = useState('')
  const [patient, setPatient] = useState(null)
  const [form, setForm] = useState({
    procedure: '', side: '', urgency: 'elective', scheduledAt: localInput(Date.now() + 24 * 3600000), durationMin: 60, theatre: 'Theatre 1',
    surgeonId: '', assistant: '', anaesthetist: '', anaesthesia: 'General', notes: '', feeSurgeon: '', feeTheatre: '', feeAnaesthesia: '',
  })
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }))
  const matches = query.trim().length < 2 ? [] : (patients || []).filter((p) => `${p.fullName} ${p.dibiaId} ${p.phone || ''}`.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 6)

  async function submit() {
    if (!patient) return toast.error('Choose the patient.')
    if (!form.procedure.trim()) return toast.error('Enter the planned procedure.')
    if (!form.scheduledAt) return toast.error('Choose the date and time.')
    setBusy(true)
    try {
      const surgeon = doctors.find((d) => d.id === form.surgeonId)
      const record = await repo.bookSurgery({
        actor,
        surgery: {
          patientId: patient.id, procedure: form.procedure.trim(), side: form.side, urgency: form.urgency, scheduledAt: fromLocal(form.scheduledAt),
          durationMin: Number(form.durationMin) || 60, theatre: form.theatre, surgeonId: surgeon?.id || '', surgeonName: surgeon?.name || '',
          assistant: form.assistant.trim(), anaesthetist: form.anaesthetist.trim(), anaesthesia: form.anaesthesia, notes: form.notes.trim(),
        },
        fees: { surgeon: Number(form.feeSurgeon) || 0, theatre: Number(form.feeTheatre) || 0, anaesthesia: Number(form.feeAnaesthesia) || 0 },
      })
      toast.success(`${patient.fullName} booked for ${record.procedure}`)
      onBooked(record)
    } catch (err) {
      toast.error(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal wide title="Book a surgery" onClose={onClose} actions={<>
      <Button variant="quiet" onClick={onClose}>Cancel</Button>
      <Button variant="primary" onClick={submit} disabled={busy}>Book surgery</Button>
    </>}>
      {patient ? (
        <div className="row-line"><span className="grow"><span className="r-title">{patient.fullName}</span><span className="r-sub">{patient.dibiaId}{patient.allergies ? ` · Allergies: ${patient.allergies}` : ''}</span></span>
          <Button size="sm" variant="quiet" onClick={() => setPatient(null)}>Change</Button></div>
      ) : (
        <Field label="Patient" htmlFor="th-patient" hint="Search by name, patient ID or phone. Register new patients at Reception first.">
          <Input id="th-patient" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Start typing a name" />
          {matches.map((p) => <button key={p.id} type="button" className="result-row" onClick={() => setPatient(p)}>{p.fullName} <span className="text-muted">· {p.dibiaId}</span></button>)}
        </Field>
      )}
      <FormGrid>
        <Field label="Planned procedure" htmlFor="th-proc" required span2><Input id="th-proc" value={form.procedure} onChange={set('procedure')} placeholder="e.g. Open appendicectomy" /></Field>
        <Field label="Side / site" htmlFor="th-side"><Select id="th-side" value={form.side} onChange={set('side')}><option value="">Not applicable</option><option>Left</option><option>Right</option><option>Bilateral</option><option>Midline</option></Select></Field>
        <Field label="Urgency" htmlFor="th-urg"><Select id="th-urg" value={form.urgency} onChange={set('urgency')}>{URGENCY.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}</Select></Field>
        <Field label="Date and time (WAT)" htmlFor="th-when" required><Input id="th-when" type="datetime-local" value={form.scheduledAt} onChange={set('scheduledAt')} /></Field>
        <Field label="Expected duration (minutes)" htmlFor="th-dur"><Input id="th-dur" type="number" min="5" value={form.durationMin} onChange={set('durationMin')} /></Field>
        <Field label="Theatre" htmlFor="th-room"><Select id="th-room" value={form.theatre} onChange={set('theatre')}><option>Theatre 1</option><option>Theatre 2</option><option>Minor theatre</option><option>Labour ward theatre</option></Select></Field>
        <Field label="Surgeon" htmlFor="th-surg"><Select id="th-surg" value={form.surgeonId} onChange={set('surgeonId')}><option value="">Choose surgeon…</option>{doctors.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</Select></Field>
        <Field label="Assistant" htmlFor="th-asst"><Input id="th-asst" value={form.assistant} onChange={set('assistant')} /></Field>
        <Field label="Anaesthetist" htmlFor="th-anae"><StaffName id="th-anae" value={form.anaesthetist} onChange={set('anaesthetist')} /></Field>
        <Field label="Anaesthesia" htmlFor="th-type"><Select id="th-type" value={form.anaesthesia} onChange={set('anaesthesia')}>{ANAESTHESIA.map((a) => <option key={a}>{a}</option>)}</Select></Field>
        <Field label="Notes for the theatre team" htmlFor="th-notes" span2><Textarea id="th-notes" rows={2} value={form.notes} onChange={set('notes')} placeholder="Special equipment, blood to cross-match, implants…" /></Field>
      </FormGrid>
      <div className="section-label mt-2">Fees (go on the patient&apos;s bill now, so Cashier can collect a deposit)</div>
      <FormGrid>
        <Field label="Surgeon's fee (₦)" htmlFor="th-f1"><Input id="th-f1" type="number" min="0" value={form.feeSurgeon} onChange={set('feeSurgeon')} /></Field>
        <Field label="Theatre fee (₦)" htmlFor="th-f2"><Input id="th-f2" type="number" min="0" value={form.feeTheatre} onChange={set('feeTheatre')} /></Field>
        <Field label="Anaesthesia fee (₦)" htmlFor="th-f3"><Input id="th-f3" type="number" min="0" value={form.feeAnaesthesia} onChange={set('feeAnaesthesia')} /></Field>
      </FormGrid>
    </Modal>
  )
}

function Checklist({ items, done = {}, disabled, onToggle }) {
  return (
    <div className="th-checks">
      {items.map((item) => (
        <label key={item.id} className={`th-check ${done[item.id] ? 'done' : ''}`}>
          <input type="checkbox" checked={Boolean(done[item.id])} disabled={disabled} onChange={() => onToggle(item)} />
          <span>{item.label}{done[item.id] && <small>{done[item.id].by} · {formatDateTime(done[item.id].at)}</small>}</span>
        </label>
      ))}
    </div>
  )
}

function CaseDetail({ surgery, canEdit, onBack }) {
  const repo = useRepo()
  const toast = useToast()
  const actor = useActor()
  const { data: products } = useLiveQuery(() => repo.list('products'), [repo])
  const [eventText, setEventText] = useState('')
  const [item, setItem] = useState({ productId: '', name: '', qty: 1, unitPrice: '' })
  const [obs, setObs] = useState({ bp: '', pulse: '', spo2: '', pain: '' })
  const [cancelling, setCancelling] = useState(false)
  const [reason, setReason] = useState('')
  useRecordView({ recordType: 'surgery', recordId: surgery.id, patientId: surgery.patientId, patientName: surgery.patientName, label: `surgery ${surgery.procedure}` })

  const stamp = () => ({ by: actor.name, at: new Date().toISOString() })
  const save = async (change, opts) => {
    try { await repo.updateSurgery(surgery.id, change, { actor, ...opts }); return true } catch (err) { toast.error(err.message); return false }
  }
  const locked = !canEdit || ['completed', 'cancelled'].includes(surgery.status)
  const toggle = (group, sub) => (entry) => save((s) => {
    const current = sub ? { ...(s[group]?.[sub] || {}) } : { ...(s[group] || {}) }
    if (current[entry.id]) delete current[entry.id]
    else current[entry.id] = stamp()
    return sub ? { [group]: { ...(s[group] || {}), [sub]: current } } : { [group]: current }
  }, { action: 'surgery.checklist', text: `${entry.label}` })

  const next = nextStage(surgery.status)
  const blockers = next ? stageBlockers(surgery, next) : []
  const guide = stageGuide(surgery)
  const d = durations(surgery)
  const upcoming = nextMilestone(surgery)
  const itemsTotal = (surgery.items || []).reduce((t, i) => t + i.qty * i.unitPrice, 0)
  const op = surgery.opNote || {}
  const rec = surgery.recovery || { obs: [] }
  const aldrete = aldreteTotal(rec.aldrete)
  const product = (products || []).find((p) => p.id === item.productId)
  const showTheatre = ['in_theatre', 'recovery', 'completed'].includes(surgery.status)

  return (
    <div className="th-detail">
      <Button variant="quiet" icon="chevronLeft" onClick={onBack}>All surgeries</Button>
      <Card>
        <div className="th-banner">
          <div>
            <h2>{surgery.patientName}</h2>
            <div className="text-muted">{surgery.dibiaId} · {surgery.visitNo} · {surgery.sex || 'sex not recorded'}</div>
            <div className="th-proc">{surgery.procedure}{surgery.side ? ` (${surgery.side})` : ''}</div>
            <div className="text-muted">{formatDateTime(surgery.scheduledAt)} · {surgery.theatre} · {surgery.surgeonName || 'Surgeon not set'} · {surgery.anaesthesia}{surgery.anaesthetist ? ` (${surgery.anaesthetist})` : ''}</div>
          </div>
          <div className="th-banner-side">
            <Pill tone={TONE[surgery.status]}>{STAGE_LABEL[surgery.status]}</Pill>
            <Pill tone={surgery.urgency === 'emergency' ? 'critical' : surgery.urgency === 'urgent' ? 'pending' : 'info'} dot={false}>{URGENCY.find((u) => u.id === surgery.urgency)?.label}</Pill>
            <span className={`th-allergy ${surgery.allergies ? 'has' : ''}`}>{surgery.allergies ? `Allergies: ${surgery.allergies}` : 'No known allergies recorded'}</span>
          </div>
        </div>
        <ol className="th-stepper">
          {STAGES.map((s) => {
            const idx = STAGES.findIndex((x) => x.id === surgery.status)
            const i = STAGES.findIndex((x) => x.id === s.id)
            return <li key={s.id} className={i < idx ? 'done' : i === idx ? 'now' : ''}>{s.label}</li>
          })}
        </ol>
        {surgery.status !== 'cancelled' && guide.text && <div className="th-guide"><strong>{guide.who}:</strong> {guide.text}</div>}
        {canEdit && next && (
          <div className="th-advance">
            {blockers.length > 0 && <ul className="th-blockers">{blockers.map((b) => <li key={b}>{b}</li>)}</ul>}
            <Button variant="primary" disabled={blockers.length > 0} onClick={() => save({ status: next }, { action: 'surgery.stage', text: `Moved to ${STAGE_LABEL[next]}` })}>Move to {STAGE_LABEL[next]}</Button>
            {['booked', 'pre_op'].includes(surgery.status) && <Button variant="quiet" onClick={() => setCancelling(true)}>Cancel or postpone</Button>}
          </div>
        )}
      </Card>

      <div className="th-grid">
        <Card>
          <CardHead title={`Pre-op checklist · ${checklistCount(surgery.preOp, PRE_OP_CHECKS)}/${PRE_OP_CHECKS.length}`} />
          <Checklist items={PRE_OP_CHECKS} done={surgery.preOp} disabled={locked || !['booked', 'pre_op'].includes(surgery.status)} onToggle={toggle('preOp')} />
          {surgery.notes && <p className="text-muted">Booking notes: {surgery.notes}</p>}
        </Card>

        {showTheatre && <Card>
          <CardHead title="Theatre times" />
          <div className="th-times">
            {MILESTONES.map((m) => {
              const t = surgery.milestones?.[m.id]
              return <div key={m.id} className={`th-time ${t ? 'done' : ''}`}>
                <span>{m.label}</span>
                {t ? <strong>{formatDateTime(t.at)}<small> · {t.by}</small></strong>
                  : upcoming?.id === m.id && !locked && surgery.status === 'in_theatre'
                    ? <Button size="sm" variant="primary" onClick={() => save((s) => ({ milestones: { ...(s.milestones || {}), [m.id]: stamp() } }), { action: 'surgery.time', text: m.label })}>Tap now</Button>
                    : <span className="text-muted">-</span>}
              </div>
            })}
          </div>
          <div className="th-durations">
            <span>In theatre <strong>{formatMinutes(d.theatre)}</strong></span>
            <span>Anaesthesia <strong>{formatMinutes(d.anaesthesia)}</strong></span>
            <span>Knife to closure <strong>{formatMinutes(d.surgery)}</strong></span>
          </div>
        </Card>}
      </div>

      {showTheatre && <Card>
        <CardHead title="WHO surgical safety checklist" />
        <div className="th-who">
          {Object.entries(WHO_CHECKS).map(([key, group]) => (
            <div key={key}>
              <div className="section-label">{group.label} · {checklistCount(surgery.who?.[key], group.items)}/{group.items.length}</div>
              <Checklist items={group.items} done={surgery.who?.[key]} disabled={locked || surgery.status !== 'in_theatre'} onToggle={toggle('who', key)} />
            </div>
          ))}
        </div>
      </Card>}

      {showTheatre && <div className="th-grid">
        <Card>
          <CardHead title="What happened in theatre" />
          {!locked && surgery.status === 'in_theatre' && <>
            <div className="filter-chips mb-2">{QUICK_EVENTS.map((q) => <button key={q} type="button" className="filter-chip" onClick={() => setEventText((t) => (t ? `${t}; ${q}` : q))}>{q}</button>)}</div>
            <div className="row" style={{ gap: 8 }}>
              <Input aria-label="Event" value={eventText} onChange={(e) => setEventText(e.target.value)} placeholder="Type what happened; time and your name are added" style={{ flex: 1 }} />
              <Button variant="ghost" disabled={!eventText.trim()} onClick={async () => { if (await save({}, { action: 'surgery.event', text: eventText.trim() })) setEventText('') }}>Log</Button>
            </div>
          </>}
          <ul className="th-log">
            {[...(surgery.events || [])].reverse().map((e) => <li key={e.id}><span>{formatDateTime(e.at)}</span><span>{e.text}</span><small>{e.by}</small></li>)}
          </ul>
        </Card>

        <Card>
          <CardHead title={`Items used · ${naira(itemsTotal)}`} />
          {!locked && surgery.status === 'in_theatre' && <div className="th-item-form">
            <Select aria-label="Item from stock" value={item.productId} onChange={(e) => setItem((i) => ({ ...i, productId: e.target.value, name: '' }))}>
              <option value="">From stock…</option>
              {(products || []).filter((p) => !p.archived).sort((a, b) => a.name.localeCompare(b.name)).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            {!item.productId && <Input aria-label="Other item" placeholder="or type an item (e.g. Vicryl 2/0)" value={item.name} onChange={(e) => setItem((i) => ({ ...i, name: e.target.value }))} />}
            <Input aria-label="Quantity" type="number" min="1" value={item.qty} onChange={(e) => setItem((i) => ({ ...i, qty: e.target.value }))} style={{ width: 80 }} />
            {!item.productId && <Input aria-label="Unit price" type="number" min="0" placeholder="₦ each" value={item.unitPrice} onChange={(e) => setItem((i) => ({ ...i, unitPrice: e.target.value }))} style={{ width: 110 }} />}
            <Button variant="ghost" onClick={async () => {
              try {
                await repo.addTheatreItem({ surgeryId: surgery.id, productId: item.productId, name: item.name, qty: item.qty, unitPrice: item.unitPrice, actor })
                setItem({ productId: '', name: '', qty: 1, unitPrice: '' })
              } catch (err) { toast.error(err.message) }
            }}>Add{product ? ` ${product.name}` : ''}</Button>
          </div>}
          {!(surgery.items || []).length && <div className="empty-row">Nothing recorded yet. Items added here are taken from stock and billed straight away.</div>}
          {(surgery.items || []).map((i) => <div key={i.id} className="row-line"><span className="grow"><span className="r-title">{i.qty} × {i.name}</span><span className="r-sub">{i.by} · {formatDateTime(i.at)}{i.shortfall ? ` · ${i.shortfall} not in stock records` : ''}</span></span><span>{naira(i.qty * i.unitPrice)}</span></div>)}
          <div className="section-label mt-2">Counts (before and after)</div>
          <div className="th-counts">
            {COUNT_ITEMS.map((name) => {
              const c = surgery.counts?.[name] || {}
              const off = c.before !== undefined && c.before !== '' && c.after !== undefined && c.after !== '' && Number(c.before) !== Number(c.after)
              const setCount = (side) => (e) => { const value = e.target.value; save((s) => ({ counts: { ...(s.counts || {}), [name]: { ...(s.counts?.[name] || {}), [side]: value } } }), { action: 'surgery.count', text: `${name} count ${side}: ${value}` }) }
              return <div key={name} className={`th-count ${off ? 'off' : ''}`}>
                <span>{name}</span>
                <Input aria-label={`${name} before`} type="number" min="0" placeholder="Before" defaultValue={c.before ?? ''} disabled={locked} onBlur={setCount('before')} />
                <Input aria-label={`${name} after`} type="number" min="0" placeholder="After" defaultValue={c.after ?? ''} disabled={locked} onBlur={setCount('after')} />
                {off && <strong>Mismatch</strong>}
              </div>
            })}
          </div>
        </Card>
      </div>}

      {showTheatre && <OperationNote surgery={surgery} op={op} locked={locked} save={save} />}

      {['recovery', 'completed'].includes(surgery.status) && <Card>
        <CardHead title="Recovery" />
        {!locked && surgery.status === 'recovery' && <div className="th-item-form">
          <Input aria-label="Blood pressure" placeholder="BP e.g. 120/80" value={obs.bp} onChange={(e) => setObs((o) => ({ ...o, bp: e.target.value }))} />
          <Input aria-label="Pulse" type="number" placeholder="Pulse" value={obs.pulse} onChange={(e) => setObs((o) => ({ ...o, pulse: e.target.value }))} />
          <Input aria-label="SpO2" type="number" placeholder="SpO₂ %" value={obs.spo2} onChange={(e) => setObs((o) => ({ ...o, spo2: e.target.value }))} />
          <Input aria-label="Pain score" type="number" min="0" max="10" placeholder="Pain 0–10" value={obs.pain} onChange={(e) => setObs((o) => ({ ...o, pain: e.target.value }))} />
          <Button variant="ghost" disabled={!obs.bp && !obs.pulse && !obs.spo2} onClick={async () => {
            const row = { ...obs, ...stamp() }
            if (await save((s) => ({ recovery: { ...(s.recovery || {}), obs: [...(s.recovery?.obs || []), row] } }), { action: 'surgery.recovery_obs', text: `Recovery obs: BP ${obs.bp || '-'}, pulse ${obs.pulse || '-'}, SpO₂ ${obs.spo2 || '-'}%, pain ${obs.pain || '-'}` })) setObs({ bp: '', pulse: '', spo2: '', pain: '' })
          }}>Record</Button>
        </div>}
        {(rec.obs || []).map((o, i) => <div key={i} className="row-line"><span className="grow">BP {o.bp || '-'} · Pulse {o.pulse || '-'} · SpO₂ {o.spo2 || '-'}% · Pain {o.pain || '-'}</span><small className="text-muted">{o.by} · {formatDateTime(o.at)}</small></div>)}
        <div className="section-label mt-2">Aldrete score: {aldrete}/10 {aldrete >= 9 ? '· ready for discharge from recovery' : ''}</div>
        <div className="th-aldrete">
          {[['activity', 'Activity'], ['respiration', 'Breathing'], ['circulation', 'Circulation'], ['consciousness', 'Consciousness'], ['oxygen', 'Oxygen saturation']].map(([k, l]) => (
            <Field key={k} label={l} htmlFor={`al-${k}`}><Select id={`al-${k}`} value={rec.aldrete?.[k] ?? ''} disabled={locked} onChange={(e) => { const value = e.target.value; save((s) => ({ recovery: { ...(s.recovery || {}), aldrete: { ...(s.recovery?.aldrete || {}), [k]: value } } }), { action: 'surgery.aldrete', text: `Aldrete ${l}: ${value}` }) }}>
              <option value="">-</option><option value="2">2</option><option value="1">1</option><option value="0">0</option>
            </Select></Field>
          ))}
        </div>
        {rec.dischargedAt ? <p>Discharged from recovery to <strong>{rec.destination}</strong> · {formatDateTime(rec.dischargedAt)} · {rec.dischargedBy}</p>
          : !locked && <div className="row" style={{ gap: 8 }}>
            {['Ward', 'Home', 'ICU / HDU'].map((dest) => <Button key={dest} variant="ghost" disabled={aldrete < 9 && dest !== 'ICU / HDU'} onClick={() => save((s) => ({ recovery: { ...(s.recovery || {}), dischargedAt: new Date().toISOString(), dischargedBy: actor.name, destination: dest } }), { action: 'surgery.recovery_discharge', text: `Discharged from recovery to ${dest} (Aldrete ${aldrete})` })}>Discharge to {dest}</Button>)}
          </div>}
      </Card>}

      {cancelling && <Modal title="Cancel or postpone surgery" onClose={() => setCancelling(false)} actions={<>
        <Button variant="quiet" onClick={() => setCancelling(false)}>Back</Button>
        <Button variant="danger" disabled={!reason.trim()} onClick={async () => { if (await save({ status: 'cancelled', cancelReason: reason.trim() }, { action: 'surgery.cancelled', text: `Cancelled: ${reason.trim()}` })) setCancelling(false) }}>Cancel surgery</Button>
      </>}>
        <Field label="Reason" htmlFor="th-cancel" hint="e.g. patient not fasted, blood not available, patient unfit. Cashier refunds any deposit from Bills."><Textarea id="th-cancel" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
      </Modal>}
    </div>
  )
}

function OperationNote({ surgery, op, locked, save }) {
  const [draft, setDraft] = useState({ procedure: op.procedure || surgery.procedure, findings: op.findings || '', complications: op.complications || 'None', ebl: op.ebl || '', drains: op.drains || '', specimens: op.specimens || '', sutures: op.sutures || '', histology: op.histology || '', photography: op.photography || '', postOp: op.postOp || '', reviewOn: op.reviewOn || '' })
  const set = (k) => (e) => setDraft((d) => ({ ...d, [k]: e.target.value }))
  const { user } = useAuth()
  const [dictating, setDictating] = useState(null)
  // Dictated blood loss keeps only the number of millilitres.
  const dictate = (k, value) => setDraft((d) => ({ ...d, [k]: k === 'ebl' ? (String(value).match(/\d+/g) || []).pop() || d.ebl : value }))
  const ring = (k) => (dictating === k ? 'is-dictating' : undefined)
  return (
    <Card className="th-opnote">
      <CardHead title="Operation note">
        {op.signedBy ? <span className="text-muted">Saved by {op.signedBy} · {formatDateTime(op.signedAt)}</span> : null}
        {!locked && <ScribeButton label="Dictate hands-free" fields={OP_NOTE_SCRIBE_FIELDS} values={draft} onChange={dictate} onActiveChange={setDictating} />}
      </CardHead>
      {!locked && <p className="text-muted th-scribe-tip">Gloved? Ask the circulating nurse to tap <strong>Dictate hands-free</strong> once (or press F9 / a foot pedal), then speak: “Findings, inflamed retrocaecal appendix. Sutures, Vicryl two oh to fascia. Post-op orders, …”.</p>}
      <FormGrid>
        <Field label="Procedure performed" htmlFor="op-proc" className={ring('procedure')} span2><Input id="op-proc" value={draft.procedure} disabled={locked} onChange={set('procedure')} /></Field>
        <Field label="Findings" htmlFor="op-find" span2 className={ring('findings')}><NoteField id="op-find" field="findings" userId={user.userId} rows={3} value={draft.findings} disabled={locked} onChange={(v) => setDraft((d) => ({ ...d, findings: v }))} dictating={dictating === 'findings'} /></Field>
        <Field label="Complications" htmlFor="op-comp" className={ring('complications')}><Input id="op-comp" value={draft.complications} disabled={locked} onChange={set('complications')} /></Field>
        <Field label="Estimated blood loss (ml)" htmlFor="op-ebl" className={ring('ebl')}><Input id="op-ebl" type="number" min="0" value={draft.ebl} disabled={locked} onChange={set('ebl')} /></Field>
        <Field label="Drains" htmlFor="op-drain" className={ring('drains')}><Input id="op-drain" value={draft.drains} disabled={locked} onChange={set('drains')} /></Field>
        <Field label="Details of specimen" htmlFor="op-spec" className={ring('specimens')}><Input id="op-spec" value={draft.specimens} disabled={locked} onChange={set('specimens')} /></Field>
        <Field label="Suture materials" htmlFor="op-sut" className={ring('sutures')}><Input id="op-sut" value={draft.sutures} disabled={locked} onChange={set('sutures')} placeholder="e.g. Vicryl 2/0 to linea alba, nylon 3/0 to skin" /></Field>
        <Field label="Histology (material sent)" htmlFor="op-hist" className={ring('histology')}><Input id="op-hist" value={draft.histology} disabled={locked} onChange={set('histology')} placeholder="Order Histopathology from the lab worklist" /></Field>
        <Field label="Photography (if any)" htmlFor="op-photo" className={ring('photography')} span2><Input id="op-photo" value={draft.photography} disabled={locked} onChange={set('photography')} placeholder="What was photographed and where the images are kept" /></Field>
        <Field label="Post-op orders (for the ward)" htmlFor="op-post" span2 className={ring('postOp')}><NoteField id="op-post" field="postOp" userId={user.userId} rows={3} value={draft.postOp} disabled={locked} onChange={(v) => setDraft((d) => ({ ...d, postOp: v }))} placeholder="Observations, analgesia, fluids, antibiotics, diet, mobilisation, wound care" dictating={dictating === 'postOp'} /></Field>
        <Field label="Post-op review date" htmlFor="op-rev" hint="Shows as a reminder to the surgeon."><Input id="op-rev" type="date" value={draft.reviewOn} disabled={locked} onChange={set('reviewOn')} /></Field>
      </FormGrid>
      {!locked && <Button variant="primary" className="mt-2" onClick={() => save((s) => ({ opNote: { ...draft, signedBy: s.surgeonName || 'Surgeon', signedAt: new Date().toISOString() } }), { action: 'surgery.op_note', text: 'Operation note saved' })}>Save operation note</Button>}
    </Card>
  )
}

export function SurgeryReminders({ surgeries, limit = 6 }) {
  const list = surgeryReminders(surgeries || []).slice(0, limit)
  if (!list.length) return null
  return (
    <Card className="th-reminders">
      <CardHead title="Theatre reminders" />
      {list.map((r) => <Link key={r.id} to={`../theatre?case=${r.surgeryId}`} relative="path" className={`th-reminder ${r.tone}`}>{r.text}</Link>)}
    </Card>
  )
}

export default function TheatrePage() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const [params, setParams] = useSearchParams()
  const [booking, setBooking] = useState(false)
  const canEdit = can(PERM.CLINICAL_WORKSPACE)
  const { data: surgeries } = useLiveQuery(() => repo.list('surgeries'), [repo])
  usePageHeader({
    title: 'Surgery', subtitle: 'Bookings, theatre, recovery and past surgeries',
    actions: canEdit ? <Button variant="primary" icon="plus" onClick={() => setBooking(true)}>Book surgery</Button> : null,
  }, [canEdit, user.hospitalId])

  const all = useMemo(() => (surgeries || []).slice().sort((a, b) => String(a.scheduledAt).localeCompare(String(b.scheduledAt))), [surgeries])
  const groups = {
    upcoming: all.filter((s) => ['booked', 'pre_op'].includes(s.status)),
    theatre: all.filter((s) => s.status === 'in_theatre'),
    recovery: all.filter((s) => s.status === 'recovery'),
    past: all.filter((s) => s.status === 'completed').reverse(),
    cancelled: all.filter((s) => s.status === 'cancelled').reverse(),
  }
  const open = all.find((s) => s.id === params.get('case'))
  // Theatre and recovery are different rooms with different staff, so each has its own tab.
  const filter = groups[params.get('tab')] ? params.get('tab') : 'upcoming'
  const setFilter = (tab) => setParams(tab === 'upcoming' ? {} : { tab })

  if (open) return <CaseDetail surgery={open} canEdit={canEdit} onBack={() => setParams(params.get('tab') ? { tab: params.get('tab') } : {})} />

  return (
    <>
      <SurgeryReminders surgeries={all} />
      <div className="filter-chips mb-2" role="tablist" aria-label="Surgeries">
        {[['upcoming', 'Booked and pre-op'], ['theatre', 'In theatre'], ['recovery', 'Recovery'], ['past', 'Past surgeries'], ['cancelled', 'Cancelled']].map(([k, l]) => (
          <button key={k} type="button" role="tab" aria-selected={filter === k} className={`filter-chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{l} · {groups[k].length}</button>
        ))}
      </div>
      <Card>
        <WorklistFinder rows={groups[filter]} hint="Find patient or procedure" open={s=>setParams({tab:filter,case:s.id})}/>
        {!groups[filter].length && <div className="empty-row">{filter === 'upcoming' ? 'No surgeries booked.' : 'Nothing here.'}</div>}
        {groups[filter].map((s) => {
          const bill = (s.items || []).reduce((t, i) => t + i.qty * i.unitPrice, 0)
          const t = milestoneTime(s, 'incision')
          return (
            <button key={s.id} type="button" className="th-row" onClick={() => setParams({ ...(filter !== 'upcoming' ? { tab: filter } : {}), case: s.id })}>
              <span className="th-when">{formatDateTime(t || s.scheduledAt)}</span>
              <span className="grow"><span className="r-title">{s.patientName}</span><span className="r-sub">{s.procedure}{s.side ? ` (${s.side})` : ''} · {s.theatre} · {s.surgeonName || 'Surgeon not set'}{bill ? ` · items ${naira(bill)}` : ''}</span></span>
              {s.urgency !== 'elective' && <Pill tone={s.urgency === 'emergency' ? 'critical' : 'pending'} dot={false}>{URGENCY.find((u) => u.id === s.urgency)?.label}</Pill>}
              <Pill tone={TONE[s.status]}>{STAGE_LABEL[s.status]}</Pill>
            </button>
          )
        })}
      </Card>
      {!canEdit && <p className="text-muted mt-2">Surgery fees and items used are on each patient&apos;s bill under Cashier.</p>}
      {booking && <BookingModal onClose={() => setBooking(false)} onBooked={(r) => { setBooking(false); setParams({ case: r.id }) }} />}
    </>
  )
}
