import { useMemo, useState } from 'react'
import { Button } from '@/components'
import { VITAL_PANELS, fhrConcern, outOfRange, partographLines, vitalsSeries } from '@/lib/vitalsChart'
import { formatWAT, fromWAT } from './wardTiming'
import { ActualTime, Note, WardField, WardForm } from './WardForms'

const W = 640
const H = 74
const PAD = { l: 44, r: 12, t: 8, b: 8 }

function timeScale(rows) {
  const times = rows.map((r) => Date.parse(r.at))
  const t0 = Math.min(...times)
  const t1 = Math.max(...times, t0 + 6 * 3600000)
  return (t) => PAD.l + ((Date.parse(t) - t0) / (t1 - t0)) * (W - PAD.l - PAD.r)
}

// Small multiples on one time axis: temperature, pulse, respiration, BP, SpO2.
// Hovering any panel shows that reading's values in every panel.
export function VitalsChart({ events, initial }) {
  const rows = useMemo(() => vitalsSeries(events, initial), [events, initial])
  const [hover, setHover] = useState(null)
  const [table, setTable] = useState(false)
  if (rows.length < 2) return <p className="text-muted">The chart appears once there are two or more sets of observations.</p>
  const x = timeScale(rows)
  const current = hover != null ? rows[hover] : rows.at(-1)
  const nearest = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W
    let best = 0
    rows.forEach((r, i) => { if (Math.abs(x(r.at) - px) < Math.abs(x(rows[best].at) - px)) best = i })
    setHover(best)
  }
  return (
    <div className="vitals-chart">
      <div className="vitals-chart-head">
        <span>{hover != null ? 'Reading' : 'Latest'}: <strong>{formatWAT(current.at)}</strong> · {current.by}</span>
        <Button size="sm" variant="quiet" onClick={() => setTable((t) => !t)}>{table ? 'Show chart' : 'Show as table'}</Button>
      </div>
      {table ? (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>Time</th><th>Temp °C</th><th>Pulse</th><th>Resp</th><th>BP</th><th>SpO₂ %</th><th>By</th></tr></thead>
          <tbody>{[...rows].reverse().map((r, i) => <tr key={i}>
            <td data-label="Time">{formatWAT(r.at)}</td><td data-label="Temp °C">{r.temperature ?? '-'}</td><td data-label="Pulse">{r.pulse ?? '-'}</td>
            <td data-label="Resp">{r.respiratoryRate ?? '-'}</td><td data-label="BP">{r.systolic ? `${r.systolic}/${r.diastolic ?? '?'}` : '-'}</td>
            <td data-label="SpO₂ %">{r.oxygen ?? '-'}</td><td data-label="By">{r.by}</td></tr>)}</tbody>
        </table></div>
      ) : VITAL_PANELS.map((panel) => {
        const y = (v) => PAD.t + (1 - (Math.min(panel.max, Math.max(panel.min, v)) - panel.min) / (panel.max - panel.min)) * (H - PAD.t - PAD.b)
        const pts = rows.map((r, i) => ({ r, i })).filter(({ r }) => (panel.key === 'bp' ? r.systolic != null : r[panel.key] != null))
        const flagged = pts.filter(({ r }) => outOfRange(panel, r)).length
        const value = panel.key === 'bp' ? (current.systolic ? `${current.systolic}/${current.diastolic ?? '?'}` : '-') : (current[panel.key] ?? '-')
        return (
          <div key={panel.key} className="vitals-panel">
            <div className="vitals-panel-label">
              <span>{panel.label}</span>
              <strong>{value}{value !== '-' ? ` ${panel.unit}` : ''}</strong>
              {flagged > 0 && <span className="vitals-flag" role="img" aria-label={`${flagged} outside normal`}>▲ {flagged} outside normal</span>}
            </div>
            <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${panel.label} chart`} onMouseMove={nearest} onMouseLeave={() => setHover(null)}>
              <rect x={PAD.l} y={y(panel.normal[1])} width={W - PAD.l - PAD.r} height={Math.max(1, y(panel.normal[0]) - y(panel.normal[1]))} className="vitals-band" />
              <text x={PAD.l - 6} y={y(panel.normal[1]) + 4} className="vitals-axis" textAnchor="end">{panel.normal[1]}</text>
              <text x={PAD.l - 6} y={y(panel.normal[0]) + 4} className="vitals-axis" textAnchor="end">{panel.normal[0]}</text>
              {hover != null && <line x1={x(rows[hover].at)} x2={x(rows[hover].at)} y1={PAD.t} y2={H - PAD.b} className="vitals-cross" />}
              {panel.key === 'bp' ? pts.map(({ r, i }) => (
                <g key={i} className={outOfRange(panel, r) ? 'vitals-out' : ''}>
                  <line x1={x(r.at)} x2={x(r.at)} y1={y(r.systolic)} y2={y(r.diastolic ?? r.systolic)} className="vitals-bp" />
                  <line x1={x(r.at) - 4} x2={x(r.at) + 4} y1={y(r.systolic)} y2={y(r.systolic)} className="vitals-bp" />
                  {r.diastolic != null && <line x1={x(r.at) - 4} x2={x(r.at) + 4} y1={y(r.diastolic)} y2={y(r.diastolic)} className="vitals-bp" />}
                </g>
              )) : <>
                <polyline points={pts.map(({ r }) => `${x(r.at)},${y(r[panel.key])}`).join(' ')} className="vitals-line" />
                {pts.map(({ r, i }) => <circle key={i} cx={x(r.at)} cy={y(r[panel.key])} r={hover === i ? 5.5 : 4} className={outOfRange(panel, r) ? 'vitals-dot vitals-out' : 'vitals-dot'} />)}
              </>}
            </svg>
          </div>
        )
      })}
    </div>
  )
}

const n = (v) => (v === '' || v == null ? undefined : v)

export function ObservationForm({ clock, disabled, save }) {
  return <WardForm title="Observed values" blocked={disabled} submit="Sign observation" onSave={(values) => save({
    kind: 'observation', actualAt: fromWAT(values.actualAt), values: values.values?.trim() || undefined,
    vitals: {
      temperature: n(values.temperature), pulse: n(values.pulse), respiratoryRate: n(values.respiratoryRate),
      systolic: n(values.systolic), diastolic: n(values.diastolic), oxygen: n(values.oxygen), pain: n(values.pain),
      glucose: n(values.glucose), weight: n(values.weight), urine: n(values.urine), stool: values.stool || undefined,
    },
  })}>
    <ActualTime clock={clock} />
    <div className="ward-vitals-grid">
      <WardField label="Temp (°C)"><input name="temperature" type="number" step="0.1" min="30" max="45" inputMode="decimal" /></WardField>
      <WardField label="Pulse (/min)"><input name="pulse" type="number" min="20" max="250" inputMode="numeric" /></WardField>
      <WardField label="Resp (/min)"><input name="respiratoryRate" type="number" min="4" max="80" inputMode="numeric" /></WardField>
      <WardField label="BP systolic"><input name="systolic" type="number" min="40" max="300" inputMode="numeric" /></WardField>
      <WardField label="BP diastolic"><input name="diastolic" type="number" min="20" max="200" inputMode="numeric" /></WardField>
      <WardField label="SpO₂ (%)"><input name="oxygen" type="number" min="40" max="100" inputMode="numeric" /></WardField>
      <WardField label="Pain (0–10)"><input name="pain" type="number" min="0" max="10" inputMode="numeric" /></WardField>
      <WardField label="Blood glucose (mmol/L)"><input name="glucose" type="number" step="0.1" min="0.5" max="50" inputMode="decimal" /></WardField>
      <WardField label="Weight (kg)"><input name="weight" type="number" step="0.1" min="0.3" max="400" inputMode="decimal" /></WardField>
      <WardField label="Urine (ml)"><input name="urine" type="number" min="0" max="10000" inputMode="numeric" /></WardField>
      <WardField label="Stool"><select name="stool" defaultValue=""><option value="">-</option><option>None</option><option>Normal</option><option>Loose</option><option>Hard</option><option>Bloody / black</option></select></WardField>
    </div>
    <Note name="values" label="Oxygen support, consciousness, anything else (optional)" required={false} />
  </WardForm>
}

const ASSESSMENT = [
  ['arrival', 'State on arrival', 'Conscious, semi-conscious or unconscious; walked in, wheelchair, stretcher'],
  ['skin', 'Skin', 'Normal, pale, flushed, jaundiced, dusky, cyanotic; pressure areas'],
  ['inspection', 'General inspection (head to toe)', 'e.g. conscious young man, not in respiratory distress, pale, anicteric, bilateral pitting leg oedema'],
  ['elimination', 'Elimination', 'Bowel and bladder habits, catheter'],
  ['activity', 'Activity and exercise', 'Ambulates freely / with help'],
  ['sleep', 'Sleep and rest', ''],
  ['communication', 'Communication and special senses', 'Language, hearing, sight'],
  ['selfImage', 'Feeling about self / image', ''],
  ['selfCare', 'Self care: needs help with', 'Ambulation, elimination, feeding, personal hygiene, dressing'],
  ['relationships', 'Family and social relationships', ''],
  ['sexuality', 'Sexuality and reproduction', ''],
  ['coping', 'Coping with stress', ''],
  ['values', 'Values and beliefs', 'Only what affects care (e.g. blood products, diet)'],
  ['other', 'Other information (habits)', 'Alcohol, tobacco, other'],
  ['diagnoses', 'Nursing diagnoses', 'e.g. Impaired tissue perfusion related to disease process as evidenced by BP 200/120 mmHg'],
]

export function AdmissionAssessment({ chart, clock, disabled, save }) {
  const done = chart.events.filter((e) => e.kind === 'assessment').at(-1)
  return <section className="ward-panel">
    <h3>Nursing admission assessment</h3>
    {done ? <div className="ward-record">
      {ASSESSMENT.filter(([k]) => done.sections[k]).map(([k, label]) => <p key={k}><strong>{label}:</strong> {done.sections[k]}</p>)}
      <small>{formatWAT(done.actualAt)} · {done.author}</small>
    </div> : <p className="text-muted">Not done yet. Do it when the patient arrives on the ward.</p>}
    {chart.current && <details className="ward-details" open={!done}>
      <summary>{done ? 'Update the assessment' : 'Record admission assessment'}</summary>
      <WardForm title="Nursing process: assessment" blocked={disabled} submit="Sign assessment"
        onSave={(values) => save({ kind: 'assessment', actualAt: fromWAT(values.actualAt), sections: Object.fromEntries(ASSESSMENT.map(([k]) => [k, values[k] || ''])) })}>
        <ActualTime clock={clock} />
        {ASSESSMENT.map(([k, label, hint]) => <WardField key={k} label={label}><textarea name={k} rows="2" maxLength="2000" placeholder={hint} defaultValue={done?.sections[k] || ''} /></WardField>)}
      </WardForm>
    </details>}
  </section>
}

export function CarePlan({ chart, clock, disabled, save }) {
  const plans = chart.events.filter((e) => e.kind === 'care-plan')
  const evaluations = chart.events.filter((e) => e.kind === 'addendum')
  return <section className="ward-panel">
    <h3>Nursing care plan</h3>
    {!plans.length && <p className="text-muted">No care plan yet.</p>}
    {plans.map((p) => <div className="ward-record" key={p.id}>
      <p><strong>Nursing diagnosis:</strong> {p.diagnosis}</p>
      <p><strong>Objectives:</strong> {p.objectives}</p>
      <p><strong>Nursing orders:</strong> {p.orders}</p>
      {evaluations.filter((e) => e.targetId === p.id).map((e) => <p key={e.id}><strong>Evaluation:</strong> {e.note} <small>· {e.author}, {formatWAT(e.enteredAt)}</small></p>)}
      <small>{formatWAT(p.actualAt)} · {p.author}</small>
      {chart.current && <details className="ward-details"><summary>Evaluate</summary>
        <WardForm title="Evaluation" blocked={disabled} submit="Sign evaluation" onSave={(values) => save({ kind: 'addendum', targetId: p.id, note: values.note })}>
          <Note label="Was the objective met? What changes?" />
        </WardForm>
      </details>}
    </div>)}
    {chart.current && <details className="ward-details">
      <summary>Add a nursing diagnosis</summary>
      <WardForm title="Care plan entry" blocked={disabled} submit="Sign care plan"
        onSave={(values) => save({ kind: 'care-plan', actualAt: fromWAT(values.actualAt), diagnosis: values.diagnosis, objectives: values.objectives, orders: values.orders })}>
        <ActualTime clock={clock} />
        <WardField label="Nursing diagnosis"><textarea name="diagnosis" rows="2" required maxLength="1000" /></WardField>
        <WardField label="Objectives (expected outcome and when)"><textarea name="objectives" rows="2" required maxLength="1000" /></WardField>
        <WardField label="Nursing orders (what to do)"><textarea name="orders" rows="3" required maxLength="2000" /></WardField>
      </WardForm>
    </details>}
  </section>
}

// Modified WHO partograph: cervix plotted against the alert and action lines.
export function Partograph({ chart, clock, disabled, save }) {
  const entries = chart.events.filter((e) => e.kind === 'partograph').sort((a, b) => a.actualAt.localeCompare(b.actualAt))
  const lines = partographLines(entries)
  const [open, setOpen] = useState(entries.length > 0)
  if (!open) return <section className="ward-panel"><h3>Labour (partograph)</h3>
    <p className="text-muted">For a woman in labour. Start when she is in active labour.</p>
    {chart.current && <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Start partograph</Button>}
  </section>
  const PW = 640, PH = 220, L = 36, R = 10, T = 10, B = 24
  const hours = Math.max(12, Math.ceil(Math.max(0, ...lines.points.map((p) => p.hours))) + 2)
  const px = (h) => L + (h / hours) * (PW - L - R)
  const py = (c) => T + (1 - c / 10) * (PH - T - B)
  const last = entries.at(-1)?.reading || {}
  return <section className="ward-panel">
    <h3>Labour (partograph)</h3>
    {lines.crossedAction ? <p className="partograph-alarm" role="alert">▲ Cervical progress has crossed the ACTION line. Call the obstetrician now.</p>
      : lines.crossedAlert ? <p className="partograph-warn" role="alert">▲ Progress is to the right of the ALERT line. Review and consider referral or augmentation.</p> : null}
    {fhrConcern(last.fhr) && <p className="partograph-alarm" role="alert">▲ Fetal heart rate {last.fhr}/min is outside 110–160.</p>}
    {lines.start ? <svg viewBox={`0 0 ${PW} ${PH}`} className="partograph" role="img" aria-label="Cervical dilatation against hours with alert and action lines">
      {[4, 6, 8, 10].map((c) => <g key={c}><line x1={L} x2={PW - R} y1={py(c)} y2={py(c)} className="vitals-grid" /><text x={L - 6} y={py(c) + 4} textAnchor="end" className="vitals-axis">{c} cm</text></g>)}
      {Array.from({ length: hours + 1 }, (_, h) => h % 2 === 0 && <text key={h} x={px(h)} y={PH - 6} textAnchor="middle" className="vitals-axis">{h}h</text>)}
      <line x1={px(0)} y1={py(lines.startCervix)} x2={px(10 - lines.startCervix)} y2={py(10)} className="partograph-alert" />
      <text x={px(Math.min(hours - 1, 10 - lines.startCervix)) - 4} y={py(10) + 14} textAnchor="end" className="vitals-axis">Alert</text>
      <line x1={px(4)} y1={py(lines.startCervix)} x2={px(4 + 10 - lines.startCervix)} y2={py(10)} className="partograph-action" />
      <text x={px(Math.min(hours, 4 + 10 - lines.startCervix))} y={py(10) + 14} textAnchor="end" className="vitals-axis">Action</text>
      <polyline points={lines.points.map((p) => `${px(p.hours)},${py(p.cervix)}`).join(' ')} className="vitals-line" />
      {lines.points.map((p, i) => <g key={i}><line x1={px(p.hours) - 5} x2={px(p.hours) + 5} y1={py(p.cervix) - 5} y2={py(p.cervix) + 5} className="partograph-x" /><line x1={px(p.hours) - 5} x2={px(p.hours) + 5} y1={py(p.cervix) + 5} y2={py(p.cervix) - 5} className="partograph-x" /></g>)}
    </svg> : <p className="text-muted">The cervix chart starts at the first reading of 4 cm or more.</p>}
    {entries.length > 0 && <div className="table-wrap"><table className="data">
      <thead><tr><th>Time</th><th>Cervix cm</th><th>Descent /5</th><th>FHR</th><th>Contractions /10 min</th><th>Liquor · moulding</th><th>Pulse · BP</th><th>Temp</th><th>Urine</th><th>Oxytocin · drugs</th></tr></thead>
      <tbody>{[...entries].reverse().map((e) => { const r = e.reading; return <tr key={e.id}>
        <td data-label="Time">{formatWAT(e.actualAt)}</td><td data-label="Cervix cm">{r.cervix ?? '-'}</td><td data-label="Descent /5">{r.descent ?? '-'}</td>
        <td data-label="FHR" className={fhrConcern(r.fhr) ? 'cell-critical' : ''}>{r.fhr ?? '-'}</td>
        <td data-label="Contractions">{r.contractions != null ? `${r.contractions}${r.contractionSeconds ? ` × ${r.contractionSeconds}s` : ''}` : '-'}</td>
        <td data-label="Liquor · moulding">{[r.liquor, r.moulding].filter(Boolean).join(' · ') || '-'}</td>
        <td data-label="Pulse · BP">{[r.pulse, r.systolic && `${r.systolic}/${r.diastolic ?? '?'}`].filter(Boolean).join(' · ') || '-'}</td>
        <td data-label="Temp">{r.temperature ?? '-'}</td>
        <td data-label="Urine">{[r.urineProtein && `prot ${r.urineProtein}`, r.urineAcetone && `acet ${r.urineAcetone}`, r.urineVolume && `${r.urineVolume} ml`].filter(Boolean).join(' · ') || '-'}</td>
        <td data-label="Oxytocin · drugs">{[r.oxytocin != null && `${r.oxytocin} drops/min`, r.drugs].filter(Boolean).join(' · ') || '-'}</td>
      </tr> })}</tbody>
    </table></div>}
    {chart.current && <details className="ward-details" open={!entries.length}>
      <summary>Record partograph reading</summary>
      <WardForm title="Partograph reading" blocked={disabled} submit="Sign reading" onSave={(values) => save({
        kind: 'partograph', actualAt: fromWAT(values.actualAt),
        reading: Object.fromEntries(Object.entries(values).filter(([k, v]) => k !== 'actualAt' && v !== '')),
      })}>
        <ActualTime clock={clock} />
        <div className="ward-vitals-grid">
          <WardField label="Fetal heart rate"><input name="fhr" type="number" min="50" max="220" /></WardField>
          <WardField label="Liquor"><select name="liquor" defaultValue=""><option value="">-</option><option value="I">I intact</option><option value="C">C clear</option><option value="M">M meconium</option><option value="B">B blood</option><option value="A">A absent</option></select></WardField>
          <WardField label="Moulding"><select name="moulding" defaultValue=""><option value="">-</option><option>0</option><option>+</option><option>++</option><option>+++</option></select></WardField>
          <WardField label="Cervix (cm)"><input name="cervix" type="number" min="0" max="10" step="0.5" /></WardField>
          <WardField label="Descent of head (/5)"><input name="descent" type="number" min="0" max="5" /></WardField>
          <WardField label="Contractions per 10 min"><input name="contractions" type="number" min="0" max="6" /></WardField>
          <WardField label="Each lasting (seconds)"><input name="contractionSeconds" type="number" min="0" max="120" /></WardField>
          <WardField label="Oxytocin (drops/min)"><input name="oxytocin" type="number" min="0" max="100" /></WardField>
          <WardField label="Pulse"><input name="pulse" type="number" min="30" max="200" /></WardField>
          <WardField label="BP systolic"><input name="systolic" type="number" min="50" max="260" /></WardField>
          <WardField label="BP diastolic"><input name="diastolic" type="number" min="30" max="180" /></WardField>
          <WardField label="Temp (°C)"><input name="temperature" type="number" step="0.1" min="33" max="43" /></WardField>
          <WardField label="Urine protein"><select name="urineProtein" defaultValue=""><option value="">-</option><option>Nil</option><option>Trace</option><option>+</option><option>++</option><option>+++</option></select></WardField>
          <WardField label="Urine acetone"><select name="urineAcetone" defaultValue=""><option value="">-</option><option>Nil</option><option>+</option><option>++</option><option>+++</option></select></WardField>
          <WardField label="Urine volume (ml)"><input name="urineVolume" type="number" min="0" max="3000" /></WardField>
        </div>
        <WardField label="Drugs given and IV fluids"><input name="drugs" maxLength="500" /></WardField>
      </WardForm>
    </details>}
  </section>
}
