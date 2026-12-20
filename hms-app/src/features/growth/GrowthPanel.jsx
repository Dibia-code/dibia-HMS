import { useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { Button, Icon, useToast } from '@/components'
import { useChartWidth, useFullScreen } from '@/hooks/useChartView'
import { ChartReading } from '@/features/ward/ChartReading'
import { WardField } from '@/features/ward/WardForms'
import {
  DAYS_PER_MONTH, GROWTH_INDICATORS, ageInDays, ageLabel, centileText, chartWindow, classify,
  interpretGrowth, lmsAt, measurementPoints, tableFor, valueAtZ,
} from '@/lib/growth'
import './growth.css'

const Z_LINES = [3, 2, 0, -2, -3]
const Z_CLASS = { 3: 'is-z3', 2: 'is-z2', 0: 'is-z0', '-2': 'is-z2', '-3': 'is-z3' }
const today = () => new Date().toISOString().slice(0, 10)
const LEGEND = <ul>
  <li>The curves are the WHO standard for a healthy {`child's`} growth: the <b className="lg-z0">green</b> middle line is the median (50th centile), the <b className="lg-z2">red</b> lines are 2 SD above and below (about the 98th and 2nd centiles), the black lines 3 SD.</li>
  <li>Each dot is one measurement. A child normally runs roughly parallel to one curve. A line that flattens or crosses curves downward (faltering) or upward needs review even when it is still between the red lines.</li>
  <li>Below −2 SD: underweight / stunted / wasted (by chart). Below −3 SD: severe. Weight-for-length above +2 SD: overweight; above +3 SD: obese.</li>
  <li>Under 2 years length is measured lying down; from 2 years height is measured standing. Measured the other way, the chart corrects by 0.7 cm, as WHO advises.</li>
  <li>Source: WHO Child Growth Standards (birth to 5 years, 2006) and WHO Growth Reference (5–19 years, 2007).</li>
</ul>

// MUAC (6–59 months): <11.5 cm severe acute malnutrition, 11.5–12.4 moderate, ≥12.5 normal.
const muacClass = (cm) => (cm < 11.5 ? ['alert', 'severe acute malnutrition (red)'] : cm < 12.5 ? ['warn', 'moderate acute malnutrition (yellow)'] : ['ok', 'normal (green)'])

/**
 * Growth chart for a child: WHO z-score curves, the child's measurements, a plain-language reading and a form.
 * Nurses (and triage) usually measure; doctors read. `audience` orders the panel for whoever is looking.
 */
export function GrowthPanel({ patient, audience = 'nurse', canRecord = true }) {
  const repo = useRepo()
  const { user } = useAuth()
  const toast = useToast()
  const [data, setData] = useState(null)
  const [indicator, setIndicator] = useState(null)
  const [prefill, setPrefill] = useState(null)
  const formRef = useRef(null)
  useEffect(() => { let on = true; import('@/lib/whoGrowthData.js').then((m) => on && setData(m.WHO_LMS)); return () => { on = false } }, [])

  const nowDays = ageInDays(patient.dob, new Date().toISOString())
  const points = useMemo(() => (data ? measurementPoints(patient.growth, patient, data) : []), [data, patient])
  const available = GROWTH_INDICATORS.filter((ind) => nowDays != null && (ind.key !== 'wflh' && ind.key !== 'hcfa' ? nowDays <= ind.maxDays + 366 : nowDays <= ind.maxDays + 366 || points.some((p) => p.z[ind.key] != null)))
  const active = indicator && available.some((i) => i.key === indicator) ? indicator : (nowDays > 10 * 365.25 ? 'bfa' : 'wfa')

  if (!patient.dob) return <section className="growth-panel"><h3>Growth chart</h3><p className="text-muted">Record the {`child's`} date of birth to plot growth on the WHO charts.</p></section>
  if (nowDays > 19 * 365.25) return null

  const save = async (values) => {
    const entry = {
      id: `gr_${Date.now().toString(36)}`, at: values.at, weightKg: values.weightKg || null, lengthCm: values.lengthCm || null,
      position: values.lengthCm ? values.position : null, headCm: values.headCm || null, muacCm: values.muacCm || null,
      recordedBy: user?.name || 'Staff', recordedAt: new Date().toISOString(),
    }
    await repo.update('patients', patient.id, { growth: [...(patient.growth || []), entry] })
    await repo.create('audit_log', { action: 'patient.growth_recorded', ref: patient.fullName, patientId: patient.id, kind: 'change', actorId: user?.userId, at: entry.recordedAt, after: entry })
    toast.success('Measurement saved.')
    setPrefill(null)
  }
  const pick = (values) => {
    setPrefill(values)
    if (formRef.current) { formRef.current.open = true; requestAnimationFrame(() => formRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' })) }
  }
  const latest = points.at(-1)
  const muac = [...(patient.growth || [])].reverse().find((m) => m.muacCm)
  const reading = data ? interpretGrowth(points) : []
  if (muac && nowDays >= 182 && nowDays < 1826) {
    const [level, text] = muacClass(Number(muac.muacCm))
    reading.push({ key: 'muac', label: 'MUAC', level, text: `${muac.muacCm} cm on ${muac.at}: ${text}.` })
  }

  const chart = data && <GrowthChart key={active} data={data} indicator={GROWTH_INDICATORS.find((i) => i.key === active)} patient={patient} points={points} nowDays={nowDays} onPick={canRecord ? pick : null} />
  const readingBlock = data && <ChartReading items={reading} legend={LEGEND} title="What the growth chart shows" />
  const form = canRecord && <details className="ward-details" ref={formRef} open={(audience === 'nurse' && !points.length) || undefined}>
    <summary>Record measurement</summary>
    <GrowthForm days={nowDays} prefill={prefill} onSave={save} />
  </details>

  return <section className="growth-panel">
    <header className="growth-head">
      <h3>Growth chart <span className={`growth-sex ${patient.sex === 'male' ? 'is-boy' : 'is-girl'}`}>{patient.sex === 'male' ? 'Boy' : 'Girl'} · {ageLabel(nowDays)}</span></h3>
      {latest && <span className="text-muted">Last measured {latest.at}{latest.recordedBy ? ` · ${latest.recordedBy}` : ''}</span>}
    </header>
    {latest && <dl className="growth-tiles">
      {[['wfa', 'Weight', latest.values.weightKg, 'kg'], ['lhfa', 'Length/height', latest.values.lengthCm, 'cm'], ['wflh', 'Weight-for-length', null, ''], ['bfa', 'BMI', latest.values.bmi && latest.values.bmi.toFixed(1), ''], ['hcfa', 'Head', latest.values.headCm, 'cm']]
        .filter(([k]) => latest.z[k] != null).map(([k, label, v, unit]) => {
          const z = latest.z[k], level = reading.find((r) => r.key === k)?.level || classify(k, z, latest.days).level
          return <button type="button" key={k} className={`growth-tile is-${level}${active === k ? ' is-active' : ''}`} onClick={() => setIndicator(k)} aria-pressed={active === k}>
            <dt>{label}</dt><dd>{v != null ? <>{v}<small> {unit}</small></> : <>z {z >= 0 ? '+' : ''}{z.toFixed(1)}</>}</dd>
            <span>{v != null && <>z {z >= 0 ? '+' : ''}{z.toFixed(1)} · </>}{centileText(z).replace(' centile', '')}</span>
          </button>
        })}
    </dl>}
    <div className="filter-chips growth-tabs" role="tablist" aria-label="Growth charts">
      {available.map((ind) => <button key={ind.key} type="button" role="tab" aria-selected={active === ind.key} className={`filter-chip ${active === ind.key ? 'active' : ''}`} onClick={() => setIndicator(ind.key)}>{ind.label}</button>)}
    </div>
    {!data ? <p className="text-muted">Loading WHO growth standards…</p> : audience === 'doctor' ? <>{readingBlock}{chart}{form}</> : <>{form}{chart}{readingBlock}</>}
  </section>
}

function GrowthChart({ data, indicator, patient, points, nowDays, onPick }) {
  const [ref, width] = useChartWidth()
  const [full, setFull] = useFullScreen()
  const [hover, setHover] = useState(null)
  const byLength = indicator.x === 'length'
  const pts = points.filter((p) => p.z[indicator.key] != null)
  const lastX = byLength ? pts.at(-1)?.values.lengthCm : Math.max(nowDays, pts.at(-1)?.days || 0)
  const win = chartWindow(indicator.key, byLength ? (pts.at(-1)?.days ?? nowDays) : Math.min(lastX, indicator.maxDays))
  const W = Math.max(300, width || 640)
  const H = full ? Math.max(320, window.innerHeight - 150) : Math.round(Math.min(560, Math.max(280, W * 0.58)))
  const L = 46, R = 34, T = 14, B = 34
  const sampleAt = (xv) => {
    const days = byLength ? (win.from < 65 ? 365 : 1100) : xv
    const table = tableFor(data, indicator.key, patient.sex, days, { lengthCm: byLength ? xv : undefined })
    return lmsAt(table, xv)
  }
  const step = (win.to - win.from) / 120
  const xs = Array.from({ length: 121 }, (_, i) => win.from + i * step)
  const curves = Z_LINES.map((z) => ({ z, pts: xs.map((xv) => { const lms = sampleAt(xv); return lms ? [xv, valueAtZ(lms, z)] : null }).filter(Boolean) }))
  const all = curves.flatMap((c) => c.pts.map((p) => p[1])).concat(pts.map((p) => p.values[indicator.y]))
  const yMin = Math.floor(Math.min(...all) * 0.97), yMax = Math.ceil(Math.max(...all) * 1.02)
  const sx = (v) => L + ((v - win.from) / (win.to - win.from)) * (W - L - R)
  const sy = (v) => T + (1 - (v - yMin) / (yMax - yMin)) * (H - T - B)
  const yStep = [0.5, 1, 2, 5, 10, 20].find((s) => (yMax - yMin) / s <= 12) || 20
  const yTicks = []; for (let v = Math.ceil(yMin / yStep) * yStep; v <= yMax; v += yStep) yTicks.push(Math.round(v * 10) / 10)
  const months = (win.to - win.from) / DAYS_PER_MONTH
  const xTicks = byLength ? Array.from({ length: Math.floor((win.to - win.from) / 5) + 1 }, (_, i) => win.from + i * 5)
    : months <= 7 ? Array.from({ length: 7 }, (_, i) => i * DAYS_PER_MONTH)
      : months <= 25 ? Array.from({ length: 13 }, (_, i) => i * 2 * DAYS_PER_MONTH)
        : Array.from({ length: Math.floor(months / 12) + 1 }, (_, i) => win.from + i * 12 * DAYS_PER_MONTH)
  const xLabel = (v) => byLength ? `${v}` : months <= 25 ? `${Math.round(v / DAYS_PER_MONTH)}` : `${Math.round(v / 365.25)}`
  const path = (list) => list.map(([a, b], i) => `${i ? 'L' : 'M'}${sx(a).toFixed(1)} ${sy(b).toFixed(1)}`).join(' ')
  const band = curves.find((c) => c.z === 2).pts, low = curves.find((c) => c.z === -2).pts
  const xOf = (p) => (byLength ? p.values.lengthCm : p.days)
  const inWin = pts.filter((p) => xOf(p) >= win.from - 1e-6 && xOf(p) <= win.to + 1e-6)

  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const px = ((event.clientX - box.left) / box.width) * W, py = ((event.clientY - box.top) / box.height) * H
    const near = inWin.map((p) => [p, Math.abs(sx(xOf(p)) - px)]).sort((a, b) => a[1] - b[1])[0]
    setHover(near && near[1] < 24 ? near[0] : null)
    const onDot = near && Math.hypot(sx(xOf(near[0])) - px, sy(near[0].values[indicator.y]) - py) < 12
    if (event.type === 'click' && onPick && !onDot && px >= L && px <= W - R && py >= T && py <= H - B) {
      const xv = win.from + ((px - L) / (W - L - R)) * (win.to - win.from)
      const yv = yMin + (1 - (py - T) / (H - T - B)) * (yMax - yMin)
      const field = indicator.y === 'bmi' ? 'weightKg' : indicator.y
      if (indicator.y === 'bmi') return
      const values = { [field]: field === 'weightKg' ? Math.round(yv * 10) / 10 : Math.round(yv * 2) / 2 }
      if (!byLength) {
        const at = new Date(Date.parse(patient.dob) + xv * 86400000).toISOString().slice(0, 10)
        if (at > today()) return
        values.at = at
      } else values.lengthCm = Math.round(xv * 2) / 2
      onPick(values)
    }
  }
  const hx = hover ? sx(xOf(hover)) : null
  return <div className={`tpr-scroll growth-chart-wrap${full ? ' is-full' : ''}`} ref={ref}>
    <div className="chart-full-bar">
      <strong>{indicator.label} · {patient.sex === 'male' ? 'boys' : 'girls'}{byLength ? '' : `, ${xLabel(win.from)}–${xLabel(win.to)} ${months <= 25 ? 'months' : 'years'}`}</strong>
      <Button size="sm" variant="quiet" onClick={() => setFull(!full)} aria-label={full ? 'Close full screen' : 'Expand growth chart to full screen'}>{full ? 'Close' : <><Icon name="expand" size={15} /> Full screen</>}</Button>
    </div>
    <div className="tpr-stage">
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={`growth-chart ${patient.sex === 'male' ? 'is-boy' : 'is-girl'}`} onMouseMove={move} onClick={move} onMouseLeave={() => setHover(null)}
        role="img" aria-label={`${indicator.label} chart with WHO z-score lines and ${inWin.length} measurements`}>
        <path d={`${path(band)} ${low.slice().reverse().map(([a, b]) => `L${sx(a).toFixed(1)} ${sy(b).toFixed(1)}`).join(' ')} Z`} className="growth-normal" />
        {yTicks.map((v) => <g key={`y${v}`}><line x1={L} x2={W - R} y1={sy(v)} y2={sy(v)} className="growth-grid" /><text x={L - 6} y={sy(v) + 4} textAnchor="end" className="growth-axis">{v}</text></g>)}
        {xTicks.map((v) => <g key={`x${v}`}><line x1={sx(v)} x2={sx(v)} y1={T} y2={H - B} className="growth-grid" /><text x={sx(v)} y={H - B + 16} textAnchor="middle" className="growth-axis">{xLabel(v)}</text></g>)}
        <text x={W - R} y={H - 4} textAnchor="end" className="growth-axis is-title">{byLength ? 'Length/height (cm)' : months <= 25 ? 'Age (months)' : 'Age (years)'}</text>
        <text x={12} y={T + 4} className="growth-axis is-title" transform={`rotate(-90 12 ${T + 4})`} textAnchor="end">{indicator.short} ({indicator.unit})</text>
        {curves.map((c) => c.pts.length > 1 && <g key={c.z}><path d={path(c.pts)} className={`growth-z ${Z_CLASS[c.z]}`} />
          <text x={W - R + 4} y={sy(c.pts.at(-1)[1]) + 4} className={`growth-z-label ${Z_CLASS[c.z]}`}>{c.z > 0 ? `+${c.z}` : c.z}</text></g>)}
        {!byLength && nowDays >= win.from && nowDays <= win.to && <line x1={sx(nowDays)} x2={sx(nowDays)} y1={T} y2={H - B} className="growth-today" />}
        {inWin.length > 1 && <path d={path(inWin.map((p) => [xOf(p), p.values[indicator.y]]))} className="growth-child-line" />}
        {inWin.map((p, i) => <circle key={p.id || i} cx={sx(xOf(p))} cy={sy(p.values[indicator.y])} r={i === inWin.length - 1 ? 5.5 : 4.5}
          className={`growth-dot is-${classify(indicator.key, p.z[indicator.key], p.days).level}${i === inWin.length - 1 ? ' is-latest' : ''}`} />)}
        {hx != null && <line x1={hx} x2={hx} y1={T} y2={H - B} className="growth-hover" />}
      </svg>
      {hover && <div className={`chart-tip${hx > W - 200 ? ' is-left' : ''}`} style={{ left: hx }} role="status">
        <strong>{hover.at} · {ageLabel(hover.days)}</strong>
        <dl>
          {hover.values.weightKg != null && <div className="chart-tip-row"><dt>Weight</dt><dd>{hover.values.weightKg} kg</dd></div>}
          {hover.values.lengthCm != null && <div className="chart-tip-row"><dt>{hover.position === 'standing' ? 'Height' : 'Length'}</dt><dd>{hover.lengthCm} cm{Number(hover.lengthCm) !== hover.values.lengthCm ? ` (${hover.values.lengthCm.toFixed(1)} corrected)` : ''}</dd></div>}
          {hover.values.headCm != null && <div className="chart-tip-row"><dt>Head</dt><dd>{hover.values.headCm} cm</dd></div>}
          {hover.values.bmi != null && <div className="chart-tip-row"><dt>BMI</dt><dd>{hover.values.bmi.toFixed(1)}</dd></div>}
          <div className="chart-tip-row"><dt>{indicator.short}</dt><dd>z {hover.z[indicator.key] >= 0 ? '+' : ''}{hover.z[indicator.key].toFixed(2)} · {centileText(hover.z[indicator.key])}</dd></div>
        </dl>
        {hover.recordedBy && <small>{hover.recordedBy}</small>}
      </div>}
    </div>
    {onPick && indicator.y !== 'bmi' && <p className="chart-hint">Tap the chart at a value to open the form with it filled in, or key the figures in below.</p>}
  </div>
}

function GrowthForm({ days, prefill, onSave }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (!prefill || !ref.current) return
    Object.entries(prefill).forEach(([k, v]) => { const el = ref.current.elements.namedItem(k); if (el) el.value = v })
  }, [prefill])
  const submit = async (event) => {
    event.preventDefault()
    const values = Object.fromEntries(new FormData(event.currentTarget))
    if (!values.weightKg && !values.lengthCm && !values.headCm && !values.muacCm) return
    setBusy(true)
    try { await onSave(values); event.target.reset() } finally { setBusy(false) }
  }
  return <form ref={ref} className="growth-form" onSubmit={submit}>
    <div className="ward-vitals-grid">
      <WardField label={`Date measured`}><input name="at" type="date" required max={today()} defaultValue={today()} /></WardField>
      <WardField label={`Weight (kg)`}><input name="weightKg" type="number" step="0.01" min="0.3" max="200" inputMode="decimal" /></WardField>
      <WardField label={days < 730.5 ? 'Length (cm)' : 'Height (cm)'}><input name="lengthCm" type="number" step="0.1" min="30" max="220" inputMode="decimal" /></WardField>
      <WardField label={`Measured`}><select name="position" defaultValue={days < 730.5 ? 'lying' : 'standing'}><option value="lying">Lying down (length)</option><option value="standing">Standing (height)</option></select></WardField>
      {days < 1856 && <WardField label={`Head circumference (cm)`}><input name="headCm" type="number" step="0.1" min="20" max="65" inputMode="decimal" /></WardField>}
      {days >= 182 && days < 1856 && <WardField label={`MUAC (cm)`}><input name="muacCm" type="number" step="0.1" min="5" max="30" inputMode="decimal" /></WardField>}
    </div>
    <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save measurement'}</Button>
  </form>
}
