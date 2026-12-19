import { useRef, useState } from 'react'
import { Button, Icon } from '@/components'
import { useChartWidth, useFullScreen } from '@/hooks/useChartView'
import { LCG_ALERTS, LCG_LABELS, LCG_SECOND_STAGE_HOURS, LCG_THRESHOLD_TEXT, cervixProgress, interpretLcg, lcgAlerts } from '@/lib/labourCareGuide'
import { ChartReading } from './ChartReading'
import { formatWAT, fromWAT } from './wardTiming'
import { ActualTime, WardField, WardForm } from './WardForms'

const HOUR = 3600000
const time = (t) => new Date(t).toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' })
const SECTIONS = [
  ['Supportive care', ['companion', 'painRelief', 'oralFluid', 'posture']],
  ['Baby', ['fhr', 'fhrDecel', 'liquor', 'fetalPosition', 'caput', 'moulding']],
  ['Woman', ['pulse', 'systolic', 'diastolic', 'temperature', 'urineProtein', 'urineAcetone']],
  ['Labour progress', ['contractions', 'contractionSeconds', 'cervix', 'descent']],
  ['Medication', ['oxytocin', 'drugs']],
  ['Shared decision-making', ['assessment', 'plan']],
]
const EXTRA_LABELS = { oxytocin: 'Oxytocin (drops/min)', drugs: 'Medicine and IV fluids', assessment: 'Assessment', plan: 'Plan' }
const label = (k) => LCG_LABELS[k] || EXTRA_LABELS[k] || k
const isAlert = (k, v) => v != null && v !== '' && LCG_ALERTS[k]?.(v)
const LEGEND = <ul>
  <li>The WHO Labour Care Guide has no alert or action lines. Each observation has an <b>alert threshold</b> (shown in the paper view); a value at or beyond it is highlighted and needs an action written under Assessment and Plan.</li>
  <li>Active first stage starts at 5 cm. Progress is judged by <b>time at each dilatation</b>: alert at 5 cm after 6 h, 6 cm 5 h, 7 cm 3 h, 8 cm 2.5 h, 9 cm 2 h. Second stage: alert after 3 h for a first birth, 2 h otherwise.</li>
  <li>Supportive care: Y yes, N no, D declined by the woman. Posture: SP supine, MO mobile. FHR deceleration: N none, E early, L late, V variable. Fetal position: A anterior, P posterior, T transverse.</li>
  <li>Assess fetal heart and contractions every 30 minutes in the first stage; pulse every 4 h; vaginal examination every 4 h unless indicated.</li>
</ul>

function useView() {
  const [view, setViewState] = useState(() => (typeof localStorage !== 'undefined' && localStorage.getItem('dibia.chart.view')) || 'digital')
  const setView = (v) => { setViewState(v); try { localStorage.setItem('dibia.chart.view', v) } catch { /* private mode */ } }
  return [view, setView]
}

export function LabourCareGuide({ chart, entries, clock, disabled, save }) {
  const [view, setView] = useView()
  const [pickAt, setPickAt] = useState(null)
  const formRef = useRef(null)
  const now = Date.now()
  const para = entries.find((e) => e.start)?.start?.para ?? 0
  const alerts = lcgAlerts(entries, { para, now })
  const latestAt = entries.at(-1)?.actualAt
  const current = alerts.filter((a) => a.at === latestAt || a.key === 'cervix' || a.key === 'second')
  const pick = (at) => {
    setPickAt(at)
    if (formRef.current) { formRef.current.open = true; formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  }
  return <section className="ward-panel ward-panel-wide lcg">
    <h3>Labour (WHO Labour Care Guide)</h3>
    {current.length > 0 && <div className="partograph-alarm lcg-alerts" role="alert">
      <strong>▲ {current.length} alert{current.length > 1 ? 's' : ''} in the latest assessment</strong>
      <ul>{current.map((a) => <li key={`${a.key}${a.at}`}>{a.text}</li>)}</ul>
      <span>Write the action under Assessment and Plan.</span>
    </div>}
    {entries.length > 0 && <div className="chart-actions-row">
      <p className="chart-hint">{chart.current ? 'Key each assessment into the form below, or tap the progress chart at a time to record for then.' : ''}</p>
      <span className="chart-range" role="group" aria-label="Chart style">{[['digital', 'Digital'], ['paper', 'Paper chart']].map(([value, text]) =>
        <button key={value} type="button" className={view === value ? 'is-on' : ''} aria-pressed={view === value} onClick={() => setView(value)}>{text}</button>)}</span>
    </div>}
    {entries.length > 0 && (view === 'paper' ? <LcgGrid entries={entries} /> : <LcgDigital entries={entries} para={para} onPick={chart.current ? pick : null} />)}
    {entries.length > 0 && <ChartReading items={interpretLcg(entries, { para, now })} legend={LEGEND} />}
    {chart.current && <details className="ward-details" open={!entries.length} ref={formRef}>
      <summary>Record assessment</summary>
      <WardForm title="Labour Care Guide assessment" blocked={disabled} submit="Sign assessment" onSave={(values) => {
        const { actualAt, gravida, para: p, ...rest } = values
        return save({
          kind: 'partograph', actualAt: fromWAT(actualAt),
          reading: Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== '')),
          ...(!entries.length ? { start: { method: 'lcg', gravida, para: p } } : {}),
        })
      }}>
        <ActualTime clock={clock} at={pickAt} />
        {!entries.length && <div className="ward-vitals-grid">
          <WardField label="Gravida"><input name="gravida" type="number" min="1" max="20" /></WardField>
          <WardField label="Para (previous births)"><input name="para" type="number" min="0" max="20" /></WardField>
        </div>}
        {SECTIONS.map(([title, keys]) => <fieldset key={title} className="lcg-fieldset">
          <legend>{title}</legend>
          <div className="ward-vitals-grid">{keys.map((k) => <LcgInput key={k} name={k} />)}</div>
        </fieldset>)}
      </WardForm>
    </details>}
  </section>
}

function LcgInput({ name }) {
  const yn = <><option value="">-</option><option value="Y">Y yes</option><option value="N">N no</option><option value="D">D declined</option></>
  const opts = {
    companion: yn, painRelief: yn, oralFluid: yn,
    posture: <><option value="">-</option><option value="MO">MO mobile</option><option value="SP">SP supine</option></>,
    fhrDecel: <><option value="">-</option><option value="N">N none</option><option value="E">E early</option><option value="L">L late</option><option value="V">V variable</option></>,
    liquor: <><option value="">-</option><option value="I">I intact</option><option value="C">C clear</option><option value="M+">M+ meconium</option><option value="M++">M++</option><option value="M+++">M+++</option><option value="B">B blood</option></>,
    fetalPosition: <><option value="">-</option><option value="A">A anterior</option><option value="P">P posterior</option><option value="T">T transverse</option></>,
    caput: <><option value="">-</option><option>0</option><option>+</option><option>++</option><option>+++</option></>,
    moulding: <><option value="">-</option><option>0</option><option>+</option><option>++</option><option>+++</option></>,
    urineProtein: <><option value="">-</option><option>Nil</option><option>Trace</option><option>+</option><option>++</option><option>+++</option></>,
    urineAcetone: <><option value="">-</option><option>Nil</option><option>+</option><option>++</option><option>+++</option></>,
  }
  const nums = { fhr: [50, 220, 1], pulse: [30, 200, 1], systolic: [50, 260, 1], diastolic: [30, 180, 1], temperature: [33, 43, 0.1],
    contractions: [0, 6, 1], contractionSeconds: [0, 120, 1], cervix: [0, 10, 0.5], descent: [0, 5, 1], oxytocin: [0, 100, 1] }
  const hint = LCG_THRESHOLD_TEXT[name] && name !== 'cervix' ? ` · alert ${LCG_THRESHOLD_TEXT[name]}` : ''
  if (name === 'assessment' || name === 'plan') return <WardField label={label(name)}><textarea name={name} rows="2" maxLength="2000" /></WardField>
  if (name === 'drugs') return <WardField label={label(name)}><input name={name} maxLength="500" /></WardField>
  return <WardField label={`${label(name)}${hint}`}>{opts[name]
    ? <select name={name} defaultValue="">{opts[name]}</select>
    : <input name={name} type="number" min={nums[name][0]} max={nums[name][1]} step={nums[name][2]} inputMode="decimal" />}</WardField>
}

// Digital view: where she is now (cards), then cervical progress against the time limits for each dilatation.
function LcgDigital({ entries, para, onPick }) {
  const now = Date.now()
  const cx = cervixProgress(entries, now)
  const last = (k) => [...entries].reverse().find((e) => e.reading?.[k] != null && e.reading[k] !== '')
  const fhr = last('fhr'), ct = last('contractions'), pulse = last('pulse'), bp = last('systolic'), temp = last('temperature')
  const fhrDue = fhr ? Date.parse(fhr.actualAt) + 30 * 60000 : null
  const veDue = last('cervix') ? Date.parse(last('cervix').actualAt) + 4 * HOUR : null
  const card = (key, title, value, sub, alert, due) => <div key={key} className={`lcg-card${alert ? ' is-alert' : ''}`}>
    <dt>{title}</dt><dd>{value ?? '-'}</dd>{sub && <span>{sub}</span>}{due && <span className={due < now ? 'is-overdue' : ''}>{due < now ? 'overdue since' : 'next'} {time(due)}</span>}
  </div>
  return <div className="lcg-digital">
    <dl className="lcg-cards">
      {card('cx', 'Cervix', cx ? `${cx.cm} cm` : null, cx ? (cx.fullAt ? `full since ${time(cx.fullAt)} · alert at ${LCG_SECOND_STAGE_HOURS(para)} h` : cx.limit ? `${cx.hours.toFixed(1)} h at this cm · alert at ${cx.limit} h` : cx.cm < 5 ? 'latent phase (active from 5 cm)' : '') : '', cx?.alert, veDue)}
      {card('fhr', 'Fetal heart', fhr ? `${fhr.reading.fhr}/min` : null, fhr?.reading.fhrDecel ? `deceleration ${fhr.reading.fhrDecel}` : '', fhr && (isAlert('fhr', fhr.reading.fhr) || isAlert('fhrDecel', fhr.reading.fhrDecel)), fhrDue)}
      {card('ct', 'Contractions', ct ? `${ct.reading.contractions} /10 min` : null, ct?.reading.contractionSeconds ? `${ct.reading.contractionSeconds} s each` : '', ct && (isAlert('contractions', ct.reading.contractions) || isAlert('contractionSeconds', ct.reading.contractionSeconds)))}
      {card('mother', 'Mother', [pulse && `P ${pulse.reading.pulse}`, bp && `BP ${bp.reading.systolic}/${bp.reading.diastolic ?? '?'}`].filter(Boolean).join(' · ') || null, temp ? `${temp.reading.temperature} °C` : '',
        (pulse && isAlert('pulse', pulse.reading.pulse)) || (bp && (isAlert('systolic', bp.reading.systolic) || isAlert('diastolic', bp.reading.diastolic))) || (temp && isAlert('temperature', temp.reading.temperature)))}
    </dl>
    <LcgProgress entries={entries} onPick={onPick} />
    <details className="ward-details"><summary>All assessments</summary><LcgGrid entries={entries} compact /></details>
  </div>
}

// Cervix (X) and descent (O) against hours; each dilatation reached has a bar showing how long she has
// been at it, turning red once it passes the Labour Care Guide limit.
function LcgProgress({ entries, onPick }) {
  const [ref, width] = useChartWidth()
  const [full, setFull] = useFullScreen()
  const now = Date.now()
  const exams = entries.filter((e) => e.reading?.cervix != null && e.reading.cervix !== '').map((e) => ({ t: Date.parse(e.actualAt), cm: Number(e.reading.cervix), d: e.reading.descent }))
  if (!exams.length) return <p className="text-muted">The progress chart appears after the first vaginal examination.</p>
  const t0 = exams[0].t
  const hours = Math.max(8, Math.ceil((now - t0) / HOUR) + 2)
  const W = Math.max(320, width || 640), L = 44, R = 14, T = 12, B = 30
  const H = full ? Math.max(320, window.innerHeight - 140) : Math.round(Math.min(380, Math.max(240, W * 0.42)))
  const x = (t) => L + ((t - t0) / (hours * HOUR)) * (W - L - R)
  const y = (cm) => T + (1 - (cm - 4) / 6) * (H - T - B)
  const segs = [5, 6, 7, 8, 9].map((cm) => {
    const first = exams.find((e) => Math.floor(e.cm) === cm)
    if (!first) return null
    const next = exams.find((e) => e.t > first.t && Math.floor(e.cm) > cm)
    const end = next ? next.t : now
    const limit = { 5: 6, 6: 5, 7: 3, 8: 2.5, 9: 2 }[cm]
    return { cm, from: first.t, to: end, limitAt: first.t + limit * HOUR, done: Boolean(next) }
  }).filter(Boolean)
  const click = (event) => {
    if (!onPick) return
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W
    const at = t0 + ((px - L) / (W - L - R)) * hours * HOUR
    if (at > t0 && at <= now) onPick(Math.round(at / 60000) * 60000)
  }
  return <div className={`tpr-scroll lcg-progress${full ? ' is-full' : ''}`} ref={ref}>
    <div className="chart-full-bar"><strong>Cervical progress</strong>
      <Button size="sm" variant="quiet" onClick={() => setFull(!full)} aria-label={full ? 'Close full screen' : 'Expand to full screen'}>{full ? 'Close' : <><Icon name="expand" size={15} /> Full screen</>}</Button></div>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="lcg-svg" onClick={click} role="img" aria-label="Cervical dilatation over time with Labour Care Guide time limits">
      {[4, 5, 6, 7, 8, 9, 10].map((cm) => <g key={cm}><line x1={L} x2={W - R} y1={y(cm)} y2={y(cm)} className="growth-grid" />{cm > 4 && <text x={L - 8} y={y(cm) + 4} textAnchor="end" className="growth-axis">{cm}</text>}</g>)}
      {Array.from({ length: hours + 1 }, (_, h) => <g key={h}><line x1={x(t0 + h * HOUR)} x2={x(t0 + h * HOUR)} y1={T} y2={H - B} className="growth-grid" />
        {h % (W < 480 ? 2 : 1) === 0 && <text x={x(t0 + h * HOUR)} y={H - B + 14} textAnchor={h === 0 ? 'start' : h === hours ? 'end' : 'middle'} className="growth-axis">{time(t0 + h * HOUR)}</text>}</g>)}
      <text x={8} y={T + 2} className="growth-axis is-title" transform={`rotate(-90 8 ${T + 2})`} textAnchor="end">Cervix (cm)</text>
      {segs.map((s) => {
        const over = s.to > s.limitAt
        return <g key={s.cm}>
          {!s.done && <rect x={x(s.from)} y={y(s.cm) - 5} width={Math.max(2, x(s.limitAt) - x(s.from))} height="10" rx="5" className="lcg-window" />}
          <rect x={x(s.from)} y={y(s.cm) - 5} width={Math.max(2, x(Math.min(s.to, s.limitAt)) - x(s.from))} height="10" rx="5" className="lcg-seg" />
          {over && <rect x={x(s.limitAt)} y={y(s.cm) - 5} width={Math.max(2, x(s.to) - x(s.limitAt))} height="10" rx="5" className="lcg-seg is-over" />}
          {!s.done && !over && <line x1={x(s.limitAt)} x2={x(s.limitAt)} y1={y(s.cm) - 9} y2={y(s.cm) + 9} className="lcg-limit" />}
          {!s.done && !over && <text x={x(s.limitAt) + 4} y={y(s.cm) - 8} className="lcg-limit-label">limit {time(s.limitAt)}</text>}
        </g>
      })}
      <polyline points={exams.map((e) => `${x(e.t)},${y(Math.max(4, e.cm))}`).join(' ')} className="lcg-line" />
      {exams.map((e, i) => <text key={i} x={x(e.t)} y={y(Math.max(4, e.cm)) + 5} textAnchor="middle" className="lcg-x">×</text>)}
      <line x1={x(now)} x2={x(now)} y1={T} y2={H - B} className="growth-today" />
    </svg>
  </div>
}

// Paper view: the Labour Care Guide sheet as a grid, one column per assessment, the alert threshold in the second column.
function LcgGrid({ entries, compact }) {
  const cols = compact ? [...entries].reverse() : entries
  return <div className="lcg-grid-wrap"><table className="lcg-grid">
    <thead><tr><th>Observation</th>{!compact && <th className="lcg-th-alert">Alert</th>}{cols.map((e) => <th key={e.id}>{formatWAT(e.actualAt).replace(/^\d+ \w+ \d+, /, '')}</th>)}</tr></thead>
    <tbody>{SECTIONS.map(([title, keys]) => [
      <tr key={title} className="lcg-section"><th colSpan={cols.length + (compact ? 1 : 2)}>{title}</th></tr>,
      ...keys.map((k) => <tr key={k}><th scope="row">{label(k)}</th>{!compact && <td className="lcg-th-alert">{LCG_THRESHOLD_TEXT[k] && k !== 'cervix' ? LCG_THRESHOLD_TEXT[k] : ''}</td>}
        {cols.map((e) => { const v = e.reading?.[k]; return <td key={e.id} className={isAlert(k, v) ? 'cell-critical' : ''}>{v ?? ''}</td> })}</tr>),
    ])}</tbody>
  </table></div>
}
