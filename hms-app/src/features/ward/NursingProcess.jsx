import { useContext, useId, useMemo, useRef, useState } from 'react'
import { ChartAudience, useChartWidth as useWidth, useFullScreen } from '@/hooks/useChartView'
import { ChartReading } from './ChartReading'
import { Button, Icon } from '@/components'
import { BP_BAND, GCS_BAND, TPR_BANDS, TPR_BP, TPR_SLOT_HOURS, VITAL_PANELS, fhrConcern, gcsTotal, interpretPartograph, interpretVitals, news2, nextObsDue, outOfRange, partographLines, tprGrid, vitalsSeries } from '@/lib/vitalsChart'
import { formatWAT, fromWAT } from './wardTiming'
import { ActualTime, Note, WardField, WardForm } from './WardForms'
import { LabourCareGuide } from './LabourCareGuide'
import { useHospital } from '@/hooks/useHospital'
import { labourChartFor } from '@/lib/labourCareGuide'

const HOUR = 3600000
const watParts = (t, opts) => new Date(t).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', ...opts })
const BP_PANEL = VITAL_PANELS.find((p) => p.key === 'bp')
const ROWS = [
  { key: 'news', label: 'NEWS2' },
  { key: 'oxygen', label: 'SpO₂ %' },
  { key: 'pain', label: 'Pain /10' },
  { key: 'urine', label: 'Urine ml' },
  { key: 'stool', label: 'Stool' },
  { key: 'weight', label: 'Weight kg' },
]

const TPR_LEGEND = <ul>
  <li>Columns are days, split into 4-hourly slots (6, 10, 2, 6, 10, 2), as on the paper chart.</li>
  <li><b className="lg-temp">Blue</b> temperature, <b className="lg-pulse">red</b> pulse, <b className="lg-resp">green</b> respiration and <b className="lg-gcs">brown</b> Glasgow Coma Scale, each against its own scale on the left. The shaded strip is the normal range.</li>
  <li>Blood pressure is the dashed arrow: the top arrowhead is the systolic, the bottom one the diastolic, read on the BP scale on the right. Red arrows indicate readings needing review.</li>
  <li>A hollow red dot is a reading outside normal. The ringed dot is the latest reading.</li>
  <li>NEWS2 (National Early Warning Score 2): 0–4 low, a single 3 or 5–6 needs urgent review, 7 or more needs emergency assessment. It needs respiration, SpO₂, systolic BP, pulse and temperature in the same set.</li>
  <li>The dotted vertical line shows when the next observations are due, from the NEWS2 frequency.</li>
</ul>

const TPR_LEGEND_DIGITAL = <ul>
  <li>Each lane has its own scale on the left: <b className="lg-temp">temperature</b>, <b className="lg-pulse">pulse</b>, <b className="lg-resp">respiration</b>, then <b>blood pressure</b>. The shaded strip is the normal range.</li>
  <li>Blood pressure is a bar from the systolic (top) to the diastolic (bottom), with the reading written above it. A red bar is outside the adult normal range or requires review.</li>
  <li>Glasgow Coma Scale is written as numbers (total and E/V/M) under the chart. A fall of 2 points or more is flagged for urgent review.</li>
  <li>A hollow red dot is outside normal; the ringed dot is the latest reading. NEWS2: 0–4 low, a single 3 or 5–6 urgent review, 7 or more emergency. The dotted line shows when the next observations are due.</li>
  <li><i>Paper chart</i> switches to the ward&apos;s paper layout (BP as arrows on the right-hand scale).</li>
</ul>

const PG_LEGEND = <ul>
  <li>Time runs left to right in half-hour columns from the first reading. Hours are numbered under the cervix chart.</li>
  <li>X marks cervical dilatation; O marks descent of the head (fifths palpable above the brim).</li>
  <li>The alert line starts at the first reading of 4 cm and rises 1 cm per hour. The action line is 4 hours to its right. Crossing the alert line means slow progress; reaching the action line needs an obstetric decision.</li>
  <li>Fetal heart: normal 110–160/min (shaded). Contractions: boxes filled per 10 minutes; dotted under 20 s, hatched 20–40 s, solid over 40 s.</li>
  <li>Maternal pulse is the red line; BP is the arrow (systolic top, diastolic bottom).</li>
  <li>Liquor: I intact, C clear, M meconium, B blood, A absent. Moulding: 0, +, ++, +++.</li>
</ul>

const RANGES = [['1', '24 h'], ['3', '3 days'], ['7', '7 days'], ['all', 'All']]
const RISK_LABEL = { low: 'Low', 'low-medium': 'Low–medium', medium: 'Medium', high: 'High' }

// The ward TPR chart as one grid, laid out like the paper chart nurses already use:
// day columns with 4-hourly slots (6 10 2 6 10 2), temperature, pulse and respiration in bands
// with their own scales on the left, BP as an arrow from systolic to diastolic on the right-hand
// scale, and SpO₂, pain, urine, stool and weight written in rows underneath.
export function VitalsChart({ age, pregnant, events, initial, onPickTime }) {
  const all = useMemo(() => vitalsSeries(events, initial).map((r) => ({ ...r, age, pregnant, newsExcluded:age==null, gcs: gcsTotal(r) ?? undefined })), [events, initial, age, pregnant])
  const [hover, setHover] = useState(null)
  const [empty, setEmpty] = useState(null)
  const [table, setTable] = useState(false)
  const [range, setRange] = useState(() => (window.innerWidth < 600 ? '1' : '3'))
  const [hidden, setHidden] = useState(() => new Set())
  // Digital view (default): BP in its own lane, GCS as rows. Paper view: the ward's paper chart layout.
  const [view, setViewState] = useState(() => (typeof localStorage !== 'undefined' && localStorage.getItem('dibia.chart.view')) || 'digital')
  const setView = (v) => { setViewState(v); try { localStorage.setItem('dibia.chart.view', v) } catch { /* private mode */ } }
  const paper = view === 'paper'
  const audience = useContext(ChartAudience)
  const [ref, width] = useWidth()
  const [full, setFull] = useFullScreen()
  const uid = useId().replace(/:/g, '')
  if (all.length < 2) return <p className="text-muted">{interpretVitals(all).find(i=>i.key==='systolic')?.text} The chart appears once there are two or more sets of observations.</p>
  const lastAt = Date.parse(all.at(-1).at)
  const inRange = range === 'all' ? all : all.filter((r) => Date.parse(r.at) >= lastAt - Number(range) * 24 * HOUR)
  const rows = inRange.length >= 2 ? inRange : all.slice(-2)
  const times = rows.map((r) => Date.parse(r.at))
  const due = nextObsDue(all)
  const now = Date.now()
  const overdue = due && due.at < now
  const grid = tprGrid([...times, ...(due ? [Math.min(due.at, now + 24 * HOUR)] : [])], range === '1' ? 1 : range === '7' ? 7 : 3)
  const slots = grid.days.length * grid.slotsPerDay
  const L = 92, R = 44, HEAD = 40, ROW = 22
  const slotW = Math.max(20, ((width || 640) - L - R - 1) / slots)
  const fitH = (window.innerHeight - 24 - 52 - HEAD - (ROWS.length + 4) * ROW - 20) / (TPR_BANDS.reduce((sum, b) => sum + b.height, 0) + (all.some((r) => r.gcs != null) ? GCS_BAND.height : 0))
  const k = full ? Math.max(1, Math.min(2.2, fitH)) : Math.min(1.7, Math.max(1, (width || 640) / 720))
  const plotW = slotW * slots
  const W = L + plotW + R
  const x = (t) => L + ((t - grid.start) / (grid.end - grid.start)) * plotW
  let top = HEAD
  const hasGcs = rows.some((r) => r.gcs != null)
  const allBands = paper ? (hasGcs ? [...TPR_BANDS, GCS_BAND] : TPR_BANDS) : [...TPR_BANDS, BP_BAND]
  const shownBands = allBands.filter((b) => !hidden.has(b.key))
  const bandDefs = shownBands.length ? shownBands : allBands
  const showBp = !hidden.has('bp') && paper
  const toggle = (key) => setHidden((h) => { const next = new Set(h); if (next.has(key)) next.delete(key); else next.add(key); return next })
  const rowDefs = hasGcs ? [...ROWS.slice(0, 1), ...(paper ? [] : [{ key: 'gcs', label: 'GCS /15' }]), { key: 'gcsEye', label: 'GCS eye /4' }, { key: 'gcsVerbal', label: 'verbal /5' }, { key: 'gcsMotor', label: 'motor /6' },
    { key: 'pupils', label: 'Pupils L·R mm' }, ...ROWS.slice(1)] : ROWS
  const bands = bandDefs.map((band) => { const b = { ...band, height: Math.round(band.height * k), top }; top += b.height; return b })
  const plotBottom = top
  const H = plotBottom + rowDefs.length * ROW + 6
  const yIn = (band, v) => band.top + 6 + (1 - (Math.min(band.max, Math.max(band.min, v)) - band.min) / (band.max - band.min)) * (band.height - 12)
  const yBp = (v) => HEAD + 6 + (1 - (Math.min(TPR_BP.max, Math.max(TPR_BP.min, v)) - TPR_BP.min) / (TPR_BP.max - TPR_BP.min)) * (plotBottom - HEAD - 12)
  const ticks = (band, step) => { const out = []; for (let v = band.min; v <= band.max + 1e-9; v += step) out.push(Math.round(v * 10) / 10); return out }
  const current = hover != null ? rows[hover] : rows.at(-1)
  const currentIndex = hover != null ? hover : rows.length - 1
  const previous = rows[currentIndex - 1]
  const scores = rows.map((r) => news2(r))
  const latestScore = news2(all.at(-1))
  const pick = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W
    let best = 0
    times.forEach((t, i) => { if (Math.abs(x(t) - px) < Math.abs(x(times[best]) - px)) best = i })
    const near = Math.abs(x(times[best]) - px) < slotW * 0.75
    setHover(near ? best : null)
    const slot = Math.floor((px - L) / slotW)
    const at = grid.start + slot * grid.slotMs
    const free = onPickTime && !near && slot >= 0 && slot < slots && at <= now && !times.some((t) => slotOf(t) === slot)
    setEmpty(free ? slot : null)
    if (free && event.type === 'click') onPickTime(at)
  }
  const slotOf = (t) => Math.min(slots - 1, Math.floor((t - grid.start) / grid.slotMs))
  const byRowSlot = rowDefs.map((row) => {
    const cells = new Map()
    rows.forEach((r, i) => {
      const value = row.key === 'news' ? scores[i]
        : row.key === 'pupils' ? (r.pupilLeft || r.pupilRight ? (slotW < 40 ? `${r.pupilLeft ?? '?'}·${r.pupilRight ?? '?'}`
          : `${r.pupilLeft ?? '?'}${(r.pupilLeftReaction || '').charAt(0)}·${r.pupilRight ?? '?'}${(r.pupilRightReaction || '').charAt(0)}`) : null)
          : r[row.key]
      if (value != null && value !== '') cells.set(slotOf(times[i]), value)
    })
    return cells
  })
  const tiles = [
    ...TPR_BANDS.map((band) => ({ band, value: current[band.key], out: outOfRange(VITAL_PANELS.find((p) => p.key === band.key), current),
      delta: previous && current[band.key] != null && previous[band.key] != null ? Math.round((current[band.key] - previous[band.key]) * 10) / 10 : null })),
    { band: { key: 'bp', label: 'BP', unit: 'mmHg' }, value: current.systolic ? `${current.systolic}/${current.diastolic ?? '?'}` : null, out: outOfRange(BP_PANEL, current) },
    { band: { key: 'oxygen', label: 'SpO₂', unit: '%' }, value: current.oxygen, out: current.oxygen != null && current.oxygen < 95 },
    ...(all.some((r) => r.gcs != null) ? [{ band: { key: 'gcs', label: 'GCS', unit: '/15' }, value: current.gcs ?? null, out: current.gcs != null && current.gcs < 15,
      delta: previous && current.gcs != null && previous.gcs != null ? current.gcs - previous.gcs : null }] : []),
  ]
  const shownScore = scores[currentIndex]
  return (
    <div className="vitals-chart">
      <div className="vitals-chart-head">
        <span>{hover != null ? 'Reading at' : 'Latest'} <strong>{formatWAT(current.at)}</strong> · {current.by}</span>
        <span className="chart-actions">
          <span className="chart-range" role="group" aria-label="Chart style">{[['digital', 'Digital'], ['paper', 'Paper chart']].map(([value, label]) =>
            <button key={value} type="button" className={view === value ? 'is-on' : ''} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</span>
          <span className="chart-range" role="group" aria-label="Time range">{RANGES.map(([value, label]) =>
            <button key={value} type="button" className={range === value ? 'is-on' : ''} aria-pressed={range === value} onClick={() => setRange(value)}>{label}</button>)}</span>
          {!table && <Button size="sm" variant="quiet" onClick={() => setFull(true)} aria-label="Expand chart to full screen"><Icon name="expand" size={15} /> Full screen</Button>}
          <Button size="sm" variant="quiet" onClick={() => setTable((t) => !t)}>{table ? 'Show chart' : 'Show as table'}</Button>
        </span>
      </div>
      {latestScore && latestScore.risk !== 'low' && <p className={`news-banner news-${latestScore.risk}`} role="alert">
        <strong>NEWS2 {latestScore.score} · {RISK_LABEL[latestScore.risk]} risk.</strong> {latestScore.response}</p>}
      <div className="chart-status">
        {due && <span className={overdue ? 'is-overdue' : ''}>{overdue ? 'Observations overdue since' : 'Next observations due'} <strong>{formatWAT(new Date(due.at).toISOString())}</strong>{due.score ? ` (${due.hours < 1 ? 'every 15 min' : due.hours === 1 ? 'hourly' : `${due.hours}-hourly`} for NEWS2 ${due.score.score})` : ''}</span>}
        {onPickTime && !table && <span className="chart-hint">Key in readings with the form below, or tap an empty slot on the chart to record for that time.</span>}
      </div>
      {audience === 'doctor' && <ChartReading items={interpretVitals(rows)} legend={paper ? TPR_LEGEND : TPR_LEGEND_DIGITAL} />}
      <dl className="tpr-tiles">
        <div className={`tpr-tile tpr-news${shownScore ? ` news-${shownScore.risk}` : ''}`}>
          <dt>NEWS2</dt>
          <dd>{shownScore ? shownScore.score : '-'}{shownScore && <small>{RISK_LABEL[shownScore.risk]}</small>}{!shownScore && <span className="tpr-note">needs a full set</span>}</dd>
        </div>
        {tiles.map(({ band, value, out, delta }) => <div key={band.key} className={`tpr-tile tpr-${band.key}${out ? ' is-out' : ''}`}>
          <dt>{band.label}</dt>
          <dd>{value ?? '-'}{value != null && <small>{band.unit}</small>}
            {out ? <span className="tpr-out">outside normal</span> : delta ? <span className="tpr-delta">{delta > 0 ? '↑' : '↓'} {Math.abs(delta)} since previous</span> : null}</dd>
        </div>)}
      </dl>
      {table ? (
        <div className="table-wrap"><table className="data">
          <thead><tr><th>Time</th><th>Temp °C</th><th>Pulse</th><th>Resp</th><th>BP</th><th>SpO₂ %</th><th>Pain</th><th>By</th></tr></thead>
          <tbody>{[...rows].reverse().map((r, i) => <tr key={i}>
            <td data-label="Time">{formatWAT(r.at)}</td><td data-label="Temp °C">{r.temperature ?? '-'}</td><td data-label="Pulse">{r.pulse ?? '-'}</td>
            <td data-label="Resp">{r.respiratoryRate ?? '-'}</td><td data-label="BP">{r.systolic ? `${r.systolic}/${r.diastolic ?? '?'}` : '-'}</td>
            <td data-label="SpO₂ %">{r.oxygen ?? '-'}</td><td data-label="Pain">{r.pain ?? '-'}</td><td data-label="By">{r.by}</td></tr>)}</tbody>
        </table></div>
      ) : <>
      <div className="chart-bands" role="group" aria-label="Show on chart">
        <span>Show</span>
        {[...allBands.map((b) => [b.key, b.key === 'gcs' ? 'GCS' : b.key === 'bp' ? 'BP' : b.label, `tpr-${b.key}`]), ...(paper ? [['bp', 'BP', 'tpr-bp']] : [])].map(([key, label, cls]) =>
          <button key={key} type="button" className={`chart-band-chip ${cls}`} aria-pressed={!hidden.has(key)} onClick={() => toggle(key)}><span aria-hidden="true" />{label}</button>)}
      </div>
      <div className={`tpr-scroll${full ? ' is-full' : ''}`} ref={ref}>
        {full && <div className="chart-full-bar"><strong>Observations chart</strong><Button size="sm" variant="ghost" onClick={() => setFull(false)}>Close</Button></div>}
        <div className="tpr-stage">
        {width > 0 && <svg className="tpr" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
          aria-label="Temperature, pulse, respiration and blood pressure chart" onMouseMove={pick} onClick={pick} onMouseLeave={() => { setHover(null); setEmpty(null) }}>
          <defs>
            {bandDefs.map((band) => <linearGradient key={band.key} id={`${uid}-${band.key}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" className={`tpr-stop tpr-stop-${band.key}`} stopOpacity=".14" /><stop offset=".85" className={`tpr-stop tpr-stop-${band.key}`} stopOpacity="0" />
            </linearGradient>)}
            <marker id={`${uid}-up`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9" className="tpr-arrow" /></marker>
          </defs>
          <rect x={L} y={0} width={plotW} height={HEAD} className="tpr-head-band" />
          {/* Date and 4-hourly slot header */}
          {grid.days.map((d, i) => <g key={d}>
            <text x={L + i * 6 * slotW + 3 * slotW} y={15} textAnchor="middle" className="tpr-date">{watParts(d, { day: 'numeric', month: 'short' })}</text>
            {TPR_SLOT_HOURS.map((h, k) => <text key={k} x={L + (i * 6 + k) * slotW + slotW / 2} y={33} textAnchor="middle" className="tpr-slot">{h}</text>)}
          </g>)}
          {/* Bands: normal range, grid, own scale on the left */}
          {bands.map((band) => <g key={band.key}>
            <rect x={L} y={yIn(band, band.normal[1])} width={plotW} height={yIn(band, band.normal[0]) - yIn(band, band.normal[1])} className={`tpr-normal tpr-normal-${band.key}`} />
            {ticks(band, band.minor).map((v) => <line key={v} x1={L} x2={L + plotW} y1={yIn(band, v)} y2={yIn(band, v)} className={Math.abs(v / band.major - Math.round(v / band.major)) < 1e-6 ? 'tpr-grid-major' : 'tpr-grid'} />)}
            {ticks(band, band.major).filter((v) => band.key === 'respiratoryRate' || v !== band.min).map((v) => <text key={v} x={L - 6} y={yIn(band, v) + 4} textAnchor="end" className="tpr-scale">{v}</text>)}
            <text x={14} y={band.top + band.height / 2} textAnchor="middle" transform={`rotate(-90 14 ${band.top + band.height / 2})`} className={`tpr-band-label tpr-label-${band.key}`}>{band.key === 'gcs' ? 'GLASGOW COMA' : band.label.toUpperCase()}{band.key === 'temperature' ? ' °C' : ''}</text>
            <line x1={L} x2={L + plotW} y1={band.top + band.height} y2={band.top + band.height} className="tpr-band-edge" />
          </g>)}
          {/* Slot and day lines */}
          {Array.from({ length: slots + 1 }, (_, k) => <line key={k} x1={L + k * slotW} x2={L + k * slotW} y1={k % 6 === 0 ? 0 : 20} y2={H - 6} className={k % 6 === 0 ? 'tpr-day' : 'tpr-grid'} />)}
          <line x1={L} x2={L + plotW} y1={20} y2={20} className="tpr-grid" />
          <line x1={L} x2={L + plotW} y1={HEAD} y2={HEAD} className="tpr-band-edge" />
          {/* BP scale on the right, across the whole plot */}
          {showBp && <text x={L + plotW + R / 2} y={HEAD - 6} textAnchor="middle" className="tpr-band-label tpr-label-bp">BP</text>}
          {showBp && Array.from({ length: (TPR_BP.max - TPR_BP.min) / TPR_BP.major + 1 }, (_, k) => TPR_BP.min + k * TPR_BP.major).map((v) =>
            <text key={v} x={L + plotW + 6} y={yBp(v) + 4} className="tpr-scale tpr-scale-bp">{v}</text>)}
          {hover != null && <rect x={x(times[hover]) - slotW / 2} y={HEAD} width={slotW} height={H - HEAD - 6} className="tpr-hover" />}
          {empty != null && <g className="tpr-add">
            <rect x={L + empty * slotW + 1} y={HEAD + 1} width={slotW - 2} height={plotBottom - HEAD - 2} rx="4" />
            <text x={L + empty * slotW + slotW / 2} y={HEAD + 20} textAnchor="middle">+</text>
          </g>}
          {due && due.at >= grid.start && due.at <= grid.end && <g className={`tpr-due${overdue ? ' is-overdue' : ''}`}>
            <line x1={x(due.at)} x2={x(due.at)} y1={HEAD} y2={plotBottom} />
            <text x={x(due.at) + 4} y={HEAD + 12}>{overdue ? 'Overdue' : 'Due'}</text>
          </g>}
          {/* BP arrows: systolic (top) to diastolic (bottom) */}
          {showBp && rows.map((r, i) => r.systolic != null && <g key={i} className={outOfRange(BP_PANEL, r) ? 'tpr-bp is-out' : 'tpr-bp'}>
            <line x1={x(times[i])} x2={x(times[i])} y1={yBp(r.systolic)} y2={yBp(r.diastolic ?? r.systolic - 1)} markerStart={`url(#${uid}-up)`} markerEnd={`url(#${uid}-up)`} />
          </g>)}
          {/* Temperature, pulse, respiration lines */}
          {/* Digital view: BP lane, a bar from systolic (top) to diastolic (bottom) with the numbers */}
          {bands.filter((band) => band.key === 'bp').map((band) => <g key="bp" className="tpr-bpbar">
            {rows.map((r, i) => r.systolic != null && <g key={i} className={outOfRange(BP_PANEL, r) ? 'is-out' : ''}>
              <rect x={x(times[i]) - 4} y={yIn(band, r.systolic)} width="8" height={Math.max(4, yIn(band, r.diastolic ?? r.systolic) - yIn(band, r.systolic))} rx="4" />
              {(slotW >= 34 || hover === i || i === rows.length - 1) && <text x={x(times[i])} y={yIn(band, r.systolic) - 6} textAnchor="middle" className="tpr-point">{r.systolic}/{r.diastolic ?? '?'}</text>}
            </g>)}
          </g>)}
          {bands.filter((band) => band.key !== 'bp').map((band) => {
            const panel = VITAL_PANELS.find((p) => p.key === band.key) || { key: 'gcs', normal: [15, 15] }
            const pts = rows.map((r, i) => ({ r, i, t: times[i] })).filter(({ r }) => r[band.key] != null)
            const mid = (band.normal[0] + band.normal[1]) / 2
            const worst = pts.filter(({ r }) => outOfRange(panel, r)).sort((p, q) => Math.abs(q.r[band.key] - mid) - Math.abs(p.r[band.key] - mid))[0]?.i
            const line = pts.map(({ r, t }) => `${x(t)},${yIn(band, r[band.key])}`).join(' ')
            const latest = pts.at(-1)
            return <g key={band.key} className={`tpr-series tpr-${band.key}`}>
              {pts.length > 1 && <path d={`M${x(pts[0].t)},${band.top + band.height} L${line.replace(/ /g, ' L')} L${x(latest.t)},${band.top + band.height} Z`} fill={`url(#${uid}-${band.key})`} className="tpr-area" />}
              <polyline points={line} pathLength="1" />
              {latest && <circle cx={x(latest.t)} cy={yIn(band, latest.r[band.key])} r="9" className="tpr-halo" />}
              {pts.map(({ r, i, t }) => { const out = outOfRange(panel, r); return <g key={i}>
                <circle cx={x(t)} cy={yIn(band, r[band.key])} r={hover === i ? 5.5 : 4} className={out ? 'is-out' : ''} />
                {(i === worst || hover === i) && <text x={x(t)} y={yIn(band, r[band.key]) - 9} textAnchor="middle" className={`tpr-point${out ? ' is-out' : ''}`}>{r[band.key]}</text>}
              </g> })}
            </g>
          })}
          {/* Rows under the chart, written per slot like the paper chart */}
          {rowDefs.map((row, k) => <g key={row.key}>
            <text x={L - 6} y={plotBottom + k * ROW + 15} textAnchor="end" className="tpr-row-label">{row.label}</text>
            <line x1={L} x2={L + plotW} y1={plotBottom + (k + 1) * ROW} y2={plotBottom + (k + 1) * ROW} className="tpr-grid" />
            {row.key === 'news' ? [...byRowSlot[k]].map(([slot, score]) => <g key={slot} className={`news-cell news-${score.risk}`}>
              <rect x={L + slot * slotW + 2} y={plotBottom + k * ROW + 3} width={slotW - 4} height={ROW - 6} rx="4" />
              <text x={L + slot * slotW + slotW / 2} y={plotBottom + k * ROW + 15} textAnchor="middle">{score.score}</text>
            </g>) : [...byRowSlot[k]].map(([slot, value]) => <text key={slot} x={L + slot * slotW + slotW / 2} y={plotBottom + k * ROW + 15} textAnchor="middle"
              className={`tpr-cell${row.key === 'oxygen' && Number(value) < 95 ? ' is-out' : ''}${row.key.startsWith('gcs') && Number(value) < { gcs: 15, gcsEye: 4, gcsVerbal: 5, gcsMotor: 6 }[row.key] ? ' is-out' : ''}`}>{String(value).slice(0, row.key === 'pupils' ? 9 : 4)}</text>)}
          </g>)}
        </svg>}
        {hover != null && <ChartTip x={x(times[hover])} width={W} title={formatWAT(rows[hover].at)} by={rows[hover].by} items={[
          ['temperature', 'Temp', rows[hover].temperature, '°C'], ['pulse', 'Pulse', rows[hover].pulse, '/min'],
          ['respiratoryRate', 'Resp', rows[hover].respiratoryRate, '/min'], ['bp', 'BP', rows[hover].systolic != null ? `${rows[hover].systolic}/${rows[hover].diastolic ?? '?'}` : null, 'mmHg'],
          ['oxygen', 'SpO₂', rows[hover].oxygen, '%'], ['pain', 'Pain', rows[hover].pain, '/10'],
          ['pupils', 'Pupils', rows[hover].pupilLeft || rows[hover].pupilRight ? `L ${rows[hover].pupilLeft ?? '?'} ${rows[hover].pupilLeftReaction || ''} · R ${rows[hover].pupilRight ?? '?'} ${rows[hover].pupilRightReaction || ''}` : null, ''],
          ['gcs', 'GCS', rows[hover].gcs != null ? `${rows[hover].gcs} (E${rows[hover].gcsEye} V${rows[hover].gcsVerbal} M${rows[hover].gcsMotor})` : null, ''],
          ['news', 'NEWS2', scores[hover] ? `${scores[hover].score} ${RISK_LABEL[scores[hover].risk].toLowerCase()}` : null, '']]} />}
      </div></div></>}
      {audience !== 'doctor' && <ChartReading items={interpretVitals(rows)} legend={paper ? TPR_LEGEND : TPR_LEGEND_DIGITAL} />}
    </div>
  )
}

const n = (v) => (v === '' || v == null ? undefined : v)

export function ObservationForm({ clock, disabled, save, at }) {
  return <WardForm title="Observed values" blocked={disabled} submit="Sign observation" onSave={(values) => save({
    kind: 'observation', actualAt: fromWAT(values.actualAt), values: values.values?.trim() || undefined,
    vitals: {
      reason:values.reason, confirmed:values.confirmed==='on', temperature: n(values.temperature), pulse: n(values.pulse), respiratoryRate: n(values.respiratoryRate),
      systolic: n(values.systolic), diastolic: n(values.diastolic), oxygen: n(values.oxygen), pain: n(values.pain),
      glucose: n(values.glucose), weight: n(values.weight), urine: n(values.urine), stool: values.stool || undefined,
      consciousness: values.consciousness || undefined, onOxygen: values.onOxygen === 'on' || undefined,
      gcsEye: n(values.gcsEye), gcsVerbal: n(values.gcsVerbal), gcsMotor: n(values.gcsMotor),
      pupilLeft: n(values.pupilLeft), pupilRight: n(values.pupilRight),
      pupilLeftReaction: values.pupilLeftReaction || undefined, pupilRightReaction: values.pupilRightReaction || undefined,
    },
  })}>
    <ActualTime clock={clock} at={at} />
    <WardField label="Reason for unusual readings or paediatric review"><input name="reason" /></WardField>
    <label><input type="checkbox" name="confirmed"/> I rechecked the unusual readings</label>
    <div className="ward-vitals-grid">
      <WardField label="Temp (°C)"><input name="temperature" type="number" step="0.1" min="25" max="45" inputMode="decimal" /></WardField>
      <WardField label="Pulse (/min)"><input name="pulse" type="number" min="0" max="350" inputMode="numeric" /></WardField>
      <details className="ward-neuro">
        <summary>Neurological observations (Glasgow Coma Scale, pupils)</summary>
        <div className="ward-vitals-grid">
          <WardField label="Eye opening (E)"><select name="gcsEye" defaultValue=""><option value="">-</option><option value="4">4 spontaneous</option><option value="3">3 to voice</option><option value="2">2 to pain</option><option value="1">1 none</option></select></WardField>
          <WardField label="Verbal response (V)"><select name="gcsVerbal" defaultValue=""><option value="">-</option><option value="5">5 oriented</option><option value="4">4 confused</option><option value="3">3 inappropriate words</option><option value="2">2 incomprehensible sounds</option><option value="1">1 none</option></select></WardField>
          <WardField label="Motor response (M)"><select name="gcsMotor" defaultValue=""><option value="">-</option><option value="6">6 obeys commands</option><option value="5">5 localises pain</option><option value="4">4 withdraws from pain</option><option value="3">3 abnormal flexion</option><option value="2">2 extension</option><option value="1">1 none</option></select></WardField>
          <WardField label="Left pupil (mm)"><input name="pupilLeft" type="number" min="1" max="9" inputMode="numeric" /></WardField>
          <WardField label="Left reaction"><select name="pupilLeftReaction" defaultValue=""><option value="">-</option><option value="brisk">Brisk</option><option value="sluggish">Sluggish</option><option value="fixed">Fixed</option></select></WardField>
          <WardField label="Right pupil (mm)"><input name="pupilRight" type="number" min="1" max="9" inputMode="numeric" /></WardField>
          <WardField label="Right reaction"><select name="pupilRightReaction" defaultValue=""><option value="">-</option><option value="brisk">Brisk</option><option value="sluggish">Sluggish</option><option value="fixed">Fixed</option></select></WardField>
        </div>
      </details>
      <WardField label="Consciousness (ACVPU)"><select name="consciousness" defaultValue=""><option value="">-</option><option value="A">A alert</option><option value="C">C new confusion</option><option value="V">V responds to voice</option><option value="P">P responds to pain</option><option value="U">U unresponsive</option></select></WardField>
      <WardField label="On oxygen"><input name="onOxygen" type="checkbox" /></WardField>
      <WardField label="Resp (/min)"><input name="respiratoryRate" type="number" min="0" max="120" inputMode="numeric" /></WardField>
      <WardField label="BP systolic"><input name="systolic" type="number" min="1" max="300" inputMode="numeric" /></WardField>
      <WardField label="BP diastolic"><input name="diastolic" type="number" min="1" max="299" inputMode="numeric" /></WardField>
      <WardField label="SpO₂ (%)"><input name="oxygen" type="number" min="0" max="100" inputMode="numeric" /></WardField>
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
  const [pickAt, setPickAt] = useState(null)
  const formRef = useRef(null)
  const entries = chart.events.filter((e) => e.kind === 'partograph').sort((a, b) => a.actualAt.localeCompare(b.actualAt))
  const lines = partographLines(entries)
  const [open, setOpen] = useState(entries.length > 0)
  const { config } = useHospital()
  // Partograph by default; the WHO Labour Care Guide when the ward or hospital chose it (Ward settings).
  const method = labourChartFor({ entries, ward: chart.admission?.ward, wards: config.wards, hospitalDefault: config.labourChart })
  const name = method === 'lcg' ? 'Labour Care Guide' : 'partograph'
  if (!open) return <section className="ward-panel"><h3>Labour ({name})</h3>
    <p className="text-muted">For a woman in labour. {method === 'lcg' ? 'The WHO Labour Care Guide starts in the active first stage (5 cm).' : 'Start when she is in active labour.'}</p>
    {chart.current && <Button size="sm" variant="ghost" onClick={() => setOpen(true)}>Start {name}</Button>}
  </section>
  if (method === 'lcg') return <LabourCareGuide chart={chart} entries={entries} clock={clock} disabled={disabled} save={save} />
  const last = entries.at(-1)?.reading || {}
  return <section className="ward-panel ward-panel-wide">
    <h3>Labour (partograph)</h3>
    {lines.crossedAction ? <p className="partograph-alarm" role="alert">▲ Cervical progress has crossed the ACTION line. Call the obstetrician now.</p>
      : lines.crossedAlert ? <p className="partograph-warn" role="alert">▲ Progress is to the right of the ALERT line. Review and consider referral or augmentation.</p> : null}
    {fhrConcern(last.fhr) && <p className="partograph-alarm" role="alert">▲ Fetal heart rate {last.fhr}/min is outside 110–160.</p>}
    {entries.length > 0 && <PartographChart entries={entries} lines={lines} onPickTime={chart.current ? (at, values = {}) => {
      setPickAt(at)
      const form = formRef.current
      if (!form) return
      form.open = true
      // A tap on the chart also fills the value it was tapped at (e.g. the 3rd contraction box = 3 per 10 min).
      requestAnimationFrame(() => {
        Object.entries(values).forEach(([name, value]) => { const input = form.querySelector(`[name="${name}"]`); if (input) input.value = value })
        form.scrollIntoView({ behavior: 'smooth', block: 'start' })
        form.querySelector('[name="contractionSeconds"]')?.closest('label')?.classList.toggle('is-next', 'contractions' in values)
      })
    } : null} />}
    {entries.length > 0 && <details className="ward-details"><summary>All readings as a table</summary><div className="table-wrap"><table className="data">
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
    </table></div></details>}
    {chart.current && <details className="ward-details" open={!entries.length} ref={formRef}>
      <summary>Record partograph reading</summary>
      <WardForm title="Partograph reading" blocked={disabled} submit="Sign reading" onSave={(values) => save({
        kind: 'partograph', actualAt: fromWAT(values.actualAt),
        reading: Object.fromEntries(Object.entries(values).filter(([k, v]) => k !== 'actualAt' && v !== '')),
        // The first reading fixes the method, so a later settings change never switches a labour half-way.
        ...(!entries.length ? { start: { method: 'who' } } : {}),
      })}>
        <ActualTime clock={clock} at={pickAt} />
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

// Floating reading card for the charts: sits beside the hovered column, flips near the right edge.
function ChartTip({ x, width, title, by, items }) {
  const right = x > width - 200
  return <div className={`chart-tip${right ? ' is-left' : ''}`} style={{ left: x }} role="status">
    <strong>{title}</strong>
    <dl>{items.filter(([, , v]) => v != null && v !== '').map(([key, label, value, unit]) => <div key={key} className={`chart-tip-row tip-${key}`}>
      <dt>{label}</dt><dd>{value}<small>{unit}</small></dd></div>)}</dl>
    {by && <span>{by}</span>}
  </div>
}

// The modified WHO partograph as one chart on a shared time axis (half-hour columns),
// laid out like the paper form: fetal heart, liquor and moulding, cervix (X) with alert and
// action lines and descent of the head (O), contractions per 10 minutes, oxytocin, drugs,
// maternal pulse (dots) and BP (arrows), temperature, and urine.
function PartographChart({ entries, lines, onPickTime }) {
  const [view, setViewState] = useState(() => (typeof localStorage !== 'undefined' && localStorage.getItem('dibia.chart.view')) || 'digital')
  const setView = (v) => { setViewState(v); try { localStorage.setItem('dibia.chart.view', v) } catch { /* private mode */ } }
  const paper = view === 'paper'
  const [ref, width] = useWidth()
  const [full, setFull] = useFullScreen()
  const [hover, setHover] = useState(null)
  const [ghost, setGhost] = useState(null)
  const uid = useId().replace(/:/g, '')
  const t0 = Date.parse(entries[0].actualAt)
  const hrs = (iso) => (Date.parse(iso) - t0) / HOUR
  const lastH = Math.max(...entries.map((e) => hrs(e.actualAt)))
  const hours = Math.max(12, Math.ceil(lastH) + 2)
  const cols = hours * 2
  const L = 118, R = 14
  const colW = Math.max(14, ((width || 640) - L - R - 1) / cols)
  const k = Math.min(full ? 2 : 1.6, Math.max(1, (width || 640) / 720))
  const plotW = colW * cols
  const W = L + plotW + R
  const x = (h) => L + (h / hours) * plotW
  const col = (iso) => Math.min(cols - 1, Math.floor(hrs(iso) * 2 + 1e-6))
  const panels = []
  let top = 8
  const add = (key, height, extra = {}) => { const h = extra.step ? Math.round(height * k) : height; panels.push({ key, top, height: h, ...extra }); top += h }
  add('fhr', 132, { label: 'Fetal heart', min: 80, max: 200, step: 10, labelEvery: 20 })
  add('liquor', 20, { label: 'Liquor' })
  add('moulding', 20, { label: 'Moulding' })
  add('cervix', 210, { label: 'Cervix cm', min: 0, max: 10, step: 1, labelEvery: 1 })
  add('hours', 20, { label: 'Hours' })
  add('time', 20, { label: 'Time' })
  add('contractions', paper ? 70 : 34, { label: 'Contractions', min: 0, max: 5 })
  add('oxytocin', 20, { label: 'Oxytocin drops/min' })
  add('drugs', 34, { label: 'Drugs and IV fluids' })
  add('maternal', 132, { label: 'Pulse · BP', min: 60, max: 180, step: 10, labelEvery: 20 })
  add('temperature', 20, { label: 'Temp °C' })
  add('urineProtein', 20, { label: 'Urine protein' })
  add('urineAcetone', 20, { label: 'Urine acetone' })
  add('urineVolume', 20, { label: 'Urine volume ml' })
  const H = top + 6
  const P = Object.fromEntries(panels.map((p) => [p.key, p]))
  const y = (panel, v) => panel.top + 6 + (1 - (Math.min(panel.max, Math.max(panel.min, v)) - panel.min) / (panel.max - panel.min)) * (panel.height - 12)
  const with_ = (key) => entries.filter((e) => e.reading?.[key] != null && e.reading[key] !== '')
  const textRow = (key, format = (v) => v) => {
    const panel = P[key]
    const cells = new Map()
    with_(key).forEach((e) => cells.set(col(e.actualAt), format(e.reading[key])))
    return [...cells].map(([c, v]) => <text key={`${key}${c}`} x={L + c * colW + colW / 2} y={panel.top + panel.height / 2 + 4} textAnchor="middle" className="pg-cell">
      <title>{String(v)}</title>{String(v).slice(0, key === 'drugs' ? 2 : 4)}</text>)
  }
  const fhr = with_('fhr')
  const cervix = with_('cervix')
  const descent = with_('descent')
  const pulse = with_('pulse')
  const bp = with_('systolic')
  const alertStart = lines.start ? hrs(lines.start) : null
  const pick = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W
    const py = ((event.clientY - box.top) / box.height) * H
    const c = Math.floor((px - L) / colW)
    setHover(c >= 0 && c < cols ? c : null)
    const empty = c >= 0 && c < cols && !entries.some((e) => col(e.actualAt) === c)
    const panel = panels.find((p) => py >= p.top && py < p.top + p.height)
    setGhost(empty && onPickTime && panel?.key === 'contractions' ? { c, n: boxAt(py) } : null)
    if (event.type === 'click' && onPickTime && empty) {
      const at = t0 + c * 30 * 60000
      if (at <= Date.now()) onPickTime(at, valueAt(panel, py))
    }
  }
  const hovered = hover == null ? [] : entries.filter((e) => col(e.actualAt) === hover)
  const boxH = (P.contractions.height - 10) / 5
  const boxAt = (py) => Math.min(5, Math.max(1, 5 - Math.floor((py - P.contractions.top - 5) / boxH)))
  const fromY = (panel, py) => panel.max - ((py - panel.top - 6) / (panel.height - 12)) * (panel.max - panel.min)
  const valueAt = (panel, py) => {
    if (!panel) return {}
    if (panel.key === 'contractions') return paper ? { contractions: boxAt(py) } : {}
    if (panel.key === 'fhr') return { fhr: Math.round(fromY(panel, py) / 5) * 5 }
    if (panel.key === 'cervix') return { cervix: Math.max(0, Math.min(10, Math.round(fromY(panel, py) * 2) / 2)) }
    if (panel.key === 'maternal') return { pulse: Math.round(fromY(panel, py) / 2) * 2 }
    return {}
  }
  const lastFhr = fhr.at(-1), lastVe = cervix.at(-1)
  const fhrDue = lastFhr ? Date.parse(lastFhr.actualAt) + 30 * 60000 : null
  const veDue = lastVe ? Date.parse(lastVe.actualAt) + 4 * HOUR : null
  const expected10 = alertStart != null ? t0 + (alertStart + 10 - lines.startCervix) * HOUR : null
  return <>
    <div className="chart-status">
      {fhrDue && <span className={fhrDue < Date.now() ? 'is-overdue' : ''}>Fetal heart {fhrDue < Date.now() ? 'overdue since' : 'next due'} <strong>{formatWAT(new Date(fhrDue).toISOString())}</strong> (every 30 min)</span>}
      {veDue && <span className={veDue < Date.now() ? 'is-overdue' : ''}>Vaginal examination {veDue < Date.now() ? 'overdue since' : 'next due'} <strong>{formatWAT(new Date(veDue).toISOString())}</strong> (4-hourly)</span>}
      {expected10 && expected10 > Date.now() && <span>On the alert line, full dilatation by <strong>{formatWAT(new Date(expected10).toISOString())}</strong></span>}
    </div>
    <div className="chart-actions-row">
      {onPickTime ? <p className="chart-hint">Key readings into the form below, or tap the chart: tap an empty column at a value (e.g. 140 on the fetal heart, or the 3rd contraction box in the paper view) and the form opens with the time and that value filled in.</p> : <span />}
      <span className="chart-actions">
        <span className="chart-range" role="group" aria-label="Chart style">{[['digital', 'Digital'], ['paper', 'Paper chart']].map(([value, label]) =>
          <button key={value} type="button" className={view === value ? 'is-on' : ''} aria-pressed={view === value} onClick={() => setView(value)}>{label}</button>)}</span>
        <Button size="sm" variant="quiet" onClick={() => setFull(true)} aria-label="Expand partograph to full screen"><Icon name="expand" size={15} /> Full screen</Button>
      </span>
    </div>
    <div className={`tpr-scroll${full ? ' is-full' : ''}`} ref={ref}>
      {full && <div className="chart-full-bar"><strong>Partograph</strong><Button size="sm" variant="ghost" onClick={() => setFull(false)}>Close</Button></div>}
      <div className="tpr-stage">
      {width > 0 && <svg className="tpr partograph-chart" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img"
        aria-label="Partograph: fetal heart rate, cervix with alert and action lines, contractions, maternal pulse and blood pressure"
        onMouseMove={pick} onClick={pick} onMouseLeave={() => setHover(null)}>
        <defs>
          <marker id={`${uid}-arrow`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M1 1 L9 5 L1 9" className="tpr-arrow" /></marker>
          <linearGradient id={`${uid}-fhr`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" className="pg-stop-fhr" stopOpacity=".26" /><stop offset="1" className="pg-stop-fhr" stopOpacity="0" /></linearGradient>
          <linearGradient id={`${uid}-pulse`} x1="0" x2="0" y1="0" y2="1"><stop offset="0" className="pg-stop-pulse" stopOpacity=".22" /><stop offset="1" className="pg-stop-pulse" stopOpacity="0" /></linearGradient>
          <pattern id={`${uid}-hatch`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" className="pg-hatch" /></pattern>
          <pattern id={`${uid}-dots`} width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.1" className="pg-dot" /></pattern>
        </defs>
        {panels.map((panel) => <g key={panel.key}>
          {panel.step
            ? <text x={16} y={panel.top + panel.height / 2} textAnchor="middle" transform={`rotate(-90 16 ${panel.top + panel.height / 2})`} className={`tpr-band-label pg-band-${panel.key}`}>{panel.label.toUpperCase()}</text>
            : <text x={8} y={panel.top + (panel.min != null ? 16 : panel.height / 2 + 4)} className={`pg-label${panel.min != null ? ' is-strong' : ''}`}>{panel.label}{panel.key === 'contractions' && <tspan x={8} dy="12" className="pg-label-sub">per 10 min</tspan>}</text>}
          <line x1={L} x2={L + plotW} y1={panel.top + panel.height} y2={panel.top + panel.height} className="tpr-band-edge" />
          {panel.step && Array.from({ length: Math.round((panel.max - panel.min) / panel.step) + 1 }, (_, k) => panel.min + k * panel.step).map((v) => <g key={v}>
            <line x1={L} x2={L + plotW} y1={y(panel, v)} y2={y(panel, v)} className={(v - panel.min) % panel.labelEvery === 0 ? 'tpr-grid-major' : 'tpr-grid'} />
            {(v - panel.min) % panel.labelEvery === 0 && <text x={L - 6} y={y(panel, v) + 4} textAnchor="end" className="tpr-scale">{v}</text>}
          </g>)}
        </g>)}
        <line x1={L} x2={L + plotW} y1={8} y2={8} className="tpr-band-edge" />
        {Array.from({ length: cols + 1 }, (_, c) => <line key={c} x1={L + c * colW} x2={L + c * colW} y1={8} y2={H - 6} className={c % 2 === 0 ? 'tpr-grid-major' : 'tpr-grid'} />)}
        {hover != null && <rect x={L + hover * colW} y={8} width={colW} height={H - 14} className="tpr-hover" />}
        {/* Fetal heart: normal 110–160 shaded */}
        <rect x={L} y={y(P.fhr, 160)} width={plotW} height={y(P.fhr, 110) - y(P.fhr, 160)} className="pg-normal" />
        {fhr.length > 1 && <path d={`M${x(hrs(fhr[0].actualAt))},${P.fhr.top + P.fhr.height} ${fhr.map((e) => `L${x(hrs(e.actualAt))},${y(P.fhr, e.reading.fhr)}`).join(' ')} L${x(hrs(fhr.at(-1).actualAt))},${P.fhr.top + P.fhr.height} Z`} fill={`url(#${uid}-fhr)`} />}
        <polyline points={fhr.map((e) => `${x(hrs(e.actualAt))},${y(P.fhr, e.reading.fhr)}`).join(' ')} pathLength="1" className="pg-line pg-fhr pg-draw" />
        {fhr.map((e) => <circle key={e.id} cx={x(hrs(e.actualAt))} cy={y(P.fhr, e.reading.fhr)} r="3.5" className={`pg-fhr${fhrConcern(e.reading.fhr) ? ' is-out' : ''}`} />)}
        {textRow('liquor', (v) => String(v).trim().charAt(0))}
        {textRow('moulding')}
        {/* Cervix: alert line from the first reading of 4 cm or more at 1 cm/h, action line 4 h to its right */}
        {alertStart != null && <>
          <line x1={x(alertStart)} y1={y(P.cervix, lines.startCervix)} x2={x(alertStart + 10 - lines.startCervix)} y2={y(P.cervix, 10)} className="partograph-alert" />
          <text x={x(alertStart + (10 - lines.startCervix) / 2) - 6} y={y(P.cervix, lines.startCervix + (10 - lines.startCervix) / 2) - 6} textAnchor="end" className="pg-line-label pg-alert-label">Alert</text>
          {alertStart + 4 < hours && <>
            <line x1={x(alertStart + 4)} y1={y(P.cervix, lines.startCervix)} x2={x(Math.min(hours, alertStart + 4 + 10 - lines.startCervix))} y2={y(P.cervix, Math.min(10, lines.startCervix + hours - alertStart - 4))} className="partograph-action" />
            <text x={x(alertStart + 4 + (10 - lines.startCervix) / 2) + 6} y={y(P.cervix, lines.startCervix + (10 - lines.startCervix) / 2) + 14} className="pg-line-label pg-action-label">Action</text>
          </>}
        </>}
        <polyline points={cervix.map((e) => `${x(hrs(e.actualAt))},${y(P.cervix, e.reading.cervix)}`).join(' ')} className="pg-line pg-cervix" />
        {cervix.map((e) => { const cx = x(hrs(e.actualAt)), cy = y(P.cervix, e.reading.cervix); return <g key={e.id} className="partograph-x">
          <line x1={cx - 5} x2={cx + 5} y1={cy - 5} y2={cy + 5} /><line x1={cx - 5} x2={cx + 5} y1={cy + 5} y2={cy - 5} /></g> })}
        <polyline points={descent.map((e) => `${x(hrs(e.actualAt))},${y(P.cervix, e.reading.descent)}`).join(' ')} className="pg-line pg-descent" />
        {descent.map((e) => <circle key={e.id} cx={x(hrs(e.actualAt))} cy={y(P.cervix, e.reading.descent)} r="5" className="pg-descent-o" />)}
        {/* Hours since the chart started, and clock time (WAT) */}
        {Array.from({ length: hours + 1 }, (_, h) => h < hours && <g key={h}>
          <text x={L + h * 2 * colW + colW} y={P.hours.top + 14} textAnchor="middle" className="tpr-slot">{h + 1}</text>
          {h % 2 === 0 && <text x={L + h * 2 * colW} y={P.time.top + 14} textAnchor="start" className="tpr-slot">{watParts(t0 + h * HOUR, { hour: '2-digit', minute: '2-digit' })}</text>}
        </g>)}
        {/* Digital view: contractions written as number × seconds, coloured when too few or too many */}
        {!paper && [...new Map(with_('contractions').map((e) => [col(e.actualAt), e.reading])).entries()].map(([c, r]) => {
          const n = Number(r.contractions), s = Number(r.contractionSeconds || 0)
          return <text key={`ct${c}`} x={L + c * colW + colW / 2} y={P.contractions.top + 15} textAnchor="middle" className={`pg-cell pg-ct${n > 5 ? ' is-alert' : n < 3 ? ' is-warn' : ''}`}>
            <title>{`${n} contractions in 10 min${s ? `, each ${s} s` : ''}`}</title>{n}
            {s > 0 && colW >= 28 && <tspan x={L + c * colW + colW / 2} dy="12" className="pg-ct-s">{s}s</tspan>}</text>
        })}
        {/* Paper view: five empty boxes per half hour, as on the paper form */}
        {paper && Array.from({ length: 5 }, (_, k) => <line key={`cb${k}`} x1={L} x2={L + plotW} y1={P.contractions.top + 5 + k * boxH} y2={P.contractions.top + 5 + k * boxH} className="pg-box-line" />)}
        {/* Filled boxes per 10 min; dots under 20 s, hatched 20–40 s, solid over 40 s */}
        {paper && [...new Map(with_('contractions').map((e) => [col(e.actualAt), e.reading])).entries()].map(([c, r]) =>
          Array.from({ length: Math.min(5, Number(r.contractions)) }, (_, k) => {
            const s = Number(r.contractionSeconds || 0)
            const h = (P.contractions.height - 10) / 5
            return <rect key={`${c}-${k}`} x={L + c * colW + 1.5} y={P.contractions.top + 5 + (4 - k) * h + 1} width={colW - 3} height={h - 2}
              fill={s > 40 ? undefined : s >= 20 ? `url(#${uid}-hatch)` : `url(#${uid}-dots)`} className={s > 40 ? 'pg-contraction is-solid' : 'pg-contraction'} />
          }))}
        {paper && ghost && Array.from({ length: ghost.n }, (_, k) => <rect key={`g${k}`} x={L + ghost.c * colW + 1.5} y={P.contractions.top + 5 + (4 - k) * boxH + 1}
          width={colW - 3} height={boxH - 2} className="pg-contraction is-ghost" />)}
        {textRow('oxytocin')}
        {with_('drugs').map((e) => <text key={`d${e.id}`} x={L + col(e.actualAt) * colW + 2} y={P.drugs.top + 26} className="pg-note">{String(e.reading.drugs).slice(0, Math.max(6, Math.floor(colW * 6 / 7)))}</text>)}
        {/* Maternal pulse and BP */}
        {pulse.length > 1 && <path d={`M${x(hrs(pulse[0].actualAt))},${P.maternal.top + P.maternal.height} ${pulse.map((e) => `L${x(hrs(e.actualAt))},${y(P.maternal, e.reading.pulse)}`).join(' ')} L${x(hrs(pulse.at(-1).actualAt))},${P.maternal.top + P.maternal.height} Z`} fill={`url(#${uid}-pulse)`} />}
        <polyline points={pulse.map((e) => `${x(hrs(e.actualAt))},${y(P.maternal, e.reading.pulse)}`).join(' ')} pathLength="1" className="pg-line pg-pulse pg-draw" />
        {pulse.map((e) => <circle key={e.id} cx={x(hrs(e.actualAt))} cy={y(P.maternal, e.reading.pulse)} r="3.5" className="pg-pulse" />)}
        {!paper && bp.map((e, i) => { const out = e.reading.systolic >= 140 || e.reading.diastolic >= 90; const top = y(P.maternal, e.reading.systolic)
          return <g key={e.id} className={`pg-bpbar${out ? ' is-out' : ''}`}>
            <rect x={x(hrs(e.actualAt)) - 3.5} y={top} width="7" height={Math.max(4, y(P.maternal, e.reading.diastolic ?? e.reading.systolic) - top)} rx="3.5" />
            {(colW >= 30 || i === bp.length - 1) && <text x={x(hrs(e.actualAt))} y={top - 5} textAnchor="middle" className="tpr-point">{e.reading.systolic}/{e.reading.diastolic ?? '?'}</text>}
          </g> })}
        {paper && bp.map((e) => <line key={e.id} x1={x(hrs(e.actualAt))} x2={x(hrs(e.actualAt))} y1={y(P.maternal, e.reading.systolic)} y2={y(P.maternal, e.reading.diastolic ?? e.reading.systolic - 1)}
          markerStart={`url(#${uid}-arrow)`} markerEnd={`url(#${uid}-arrow)`} className={`pg-bp${e.reading.systolic >= 140 || e.reading.diastolic >= 90 ? ' is-out' : ''}`} />)}
        {textRow('temperature')}
        {textRow('urineProtein')}
        {textRow('urineAcetone')}
        {textRow('urineVolume')}
      </svg>}
      {hovered.length > 0 && <ChartTip x={L + hover * colW + colW / 2} width={W} title={formatWAT(hovered.at(-1).actualAt)} by={hovered.at(-1).author}
        items={Object.entries(Object.assign({}, ...hovered.map((e) => e.reading))).filter(([k]) => PG_NAMES[k]).map(([k, v]) => [k, PG_NAMES[k], v, PG_UNITS[k] || ''])} />}
    </div></div>
    <ChartReading items={interpretPartograph(entries, lines)} legend={PG_LEGEND} />
    <p className="pg-key"><span className="pg-key-x">X</span> cervix · <span className="pg-key-o">O</span> descent of head (fifths palpable) · {paper ? <>contractions: <span className="pg-sw pg-sw-dots" /> under 20 s <span className="pg-sw pg-sw-hatch" /> 20–40 s <span className="pg-sw pg-sw-solid" /> over 40 s</> : <>contractions: number in 10 min, seconds each; amber under 3, red over 5 · BP: bar from systolic to diastolic</>}</p>
  </>
}
const PG_UNITS = { fhr: '/min', cervix: 'cm', descent: '/5', contractions: '/10 min', contractionSeconds: 's', pulse: '/min', temperature: '°C', urineVolume: 'ml', oxytocin: 'drops/min' }
const PG_NAMES = { fhr: 'FHR', cervix: 'Cervix', descent: 'Descent', contractions: 'Contractions', contractionSeconds: 'Each lasting', pulse: 'Pulse', systolic: 'BP systolic', diastolic: 'BP diastolic', temperature: 'Temp', liquor: 'Liquor', moulding: 'Moulding', urineVolume: 'Urine ml', urineProtein: 'Protein', urineAcetone: 'Acetone', oxytocin: 'Oxytocin', drugs: 'Drugs' }
