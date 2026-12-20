import {pressureCategory} from '../../../backend/src/vital-safety.js'
// Vital-sign series for the ward TPR/BP chart and the partograph.
// Structured `vitals` are used when present; older free-text observations
// ("T 36.8, P 89, R 30, BP 190/130, SpO2 100%") are parsed so they chart too.

export const VITAL_PANELS = [
  { key: 'temperature', label: 'Temperature', unit: '°C', min: 35, max: 41, normal: [36.1, 37.5] },
  { key: 'pulse', label: 'Pulse', unit: '/min', min: 40, max: 160, normal: [60, 100] },
  { key: 'respiratoryRate', label: 'Respiration', unit: '/min', min: 5, max: 45, normal: [12, 20] },
  { key: 'bp', label: 'Blood pressure', unit: 'mmHg', min: 40, max: 240, normal: [90, 129] },
  { key: 'oxygen', label: 'SpO₂', unit: '%', min: 80, max: 100, normal: [95, 100] },
]

const num = (m) => (m ? Number(m) : undefined)

export function parseVitals(text = '') {
  const t = String(text)
  const out = {}
  const temp = t.match(/\b(?:T(?:emp(?:erature)?)?)\s*[-:=]?\s*(\d{2}(?:\.\d)?)\s*°?\s*C?/i)
  if (temp && Number(temp[1]) >= 30 && Number(temp[1]) <= 45) out.temperature = Number(temp[1])
  const pulse = t.match(/\b(?:P(?:ulse)?|HR)\s*[-:=]?\s*(\d{2,3})/i)
  if (pulse) out.pulse = num(pulse[1])
  const resp = t.match(/\b(?:R(?:esp(?:iration|iratory rate)?)?|RR)\s*[-:=]?\s*(\d{1,2})(?!\d)/i)
  if (resp) out.respiratoryRate = num(resp[1])
  const bp = t.match(/\bBP\s*[-:=]?\s*(\d{2,3})\s*\/\s*(\d{2,3})/i)
  if (bp) { out.systolic = num(bp[1]); out.diastolic = num(bp[2]) }
  const spo2 = t.match(/\bSp\s*O\s*[2₂]\s*[-:=]?\s*(\d{2,3})/i)
  if (spo2) out.oxygen = num(spo2[1])
  return out
}

// One row per observation, oldest first.
export function vitalsSeries(events = [], initial) {
  const rows = []
  if (initial) {
    const bp = String(initial.bloodPressure || '').match(/(\d{2,3})\s*\/\s*(\d{2,3})/)
    rows.push({
      at: initial.at, by: initial.author || 'Admission', temperature: num(initial.temperature), pulse: num(initial.pulse),
      respiratoryRate: num(initial.respiratoryRate), oxygen: num(initial.oxygen),
      systolic: bp ? Number(bp[1]) : undefined, diastolic: bp ? Number(bp[2]) : undefined,
    })
  }
  for (const entry of events) {
    if (entry.kind !== 'observation') continue
    const v = { ...parseVitals(entry.values), ...(entry.vitals || {}) }
    rows.push({ at: entry.actualAt, by: entry.author, ...v })
  }
  return rows.filter((r) => r.at && Object.keys(r).some((k) => !['at', 'by'].includes(k) && r[k] != null))
    .sort((a, b) => String(a.at).localeCompare(String(b.at)))
}

export function outOfRange(panel, row) {
  if (panel.key === 'bp') return row.systolic != null && pressureCategory(row)!=='Normal'
  const v = row[panel.key]
  return v != null && (v < panel.normal[0] || v > panel.normal[1])
}

// Partograph: alert line starts at the first reading of 4 cm or more and rises
// 1 cm/hour; the action line is 4 hours to its right (modified WHO).
export function partographLines(readings = []) {
  const active = readings.filter((r) => r.reading?.cervix != null).sort((a, b) => String(a.actualAt).localeCompare(String(b.actualAt)))
  const start = active.find((r) => r.reading.cervix >= 4)
  if (!start) return { start: null, points: [], crossedAlert: false, crossedAction: false }
  const t0 = Date.parse(start.actualAt)
  const c0 = start.reading.cervix
  const points = active.filter((r) => Date.parse(r.actualAt) >= t0).map((r) => ({ hours: (Date.parse(r.actualAt) - t0) / 3600000, cervix: r.reading.cervix }))
  const alertAt = (h) => Math.min(10, c0 + h)
  const actionAt = (h) => (h < 4 ? null : Math.min(10, c0 + h - 4))
  const crossedAlert = points.some((p) => p.cervix < alertAt(p.hours) - 0.01 && p.hours > 0)
  const crossedAction = points.some((p) => actionAt(p.hours) != null && p.cervix < actionAt(p.hours) - 0.01)
  return { start: start.actualAt, startCervix: c0, points, crossedAlert, crossedAction }
}

export function fhrConcern(fhr) {
  return fhr != null && (fhr < 110 || fhr > 160)
}

// The paper TPR chart's time grid: one column per day, six 4-hourly slots per day at
// 06 10 14 18 22 02 (WAT). A day column runs 06:00 to 06:00. At least `minDays` columns.
export const TPR_SLOT_HOURS = [6, 10, 14, 18, 22, 2]
export function tprGrid(times = [], minDays = 3) {
  const hour = 3600000
  const day = 24 * hour
  const wat = hour // WAT is UTC+1
  const dayStart = (t) => Math.floor((t + wat - 6 * hour) / day) * day + 6 * hour - wat
  const first = dayStart(Math.min(...times))
  const last = dayStart(Math.max(...times))
  const count = Math.max(minDays, Math.round((last - first) / day) + 1)
  const days = Array.from({ length: count }, (_, i) => first + i * day)
  return { start: first, end: first + count * day, days, slotsPerDay: 6, slotMs: 4 * hour }
}

// Bands of the combined chart, top to bottom, each with its own scale on the left
// (as on the ward's paper chart). BP uses one scale on the right across the whole height.
export const TPR_BANDS = [
  { key: 'temperature', label: 'Temperature', unit: '°C', min: 35, max: 41, major: 1, minor: 0.5, normal: [36.1, 37.5], height: 150 },
  { key: 'pulse', label: 'Pulse', unit: '/min', min: 40, max: 160, major: 20, minor: 10, normal: [60, 100], height: 150 },
  { key: 'respiratoryRate', label: 'Respiration', unit: '/min', min: 0, max: 50, major: 10, minor: 5, normal: [12, 20], height: 110 },
]
export const TPR_BP = { min: 0, max: 280, major: 40 }
// Digital view: blood pressure in its own lane (systolic–diastolic bar), instead of the paper chart's overlaid arrows.
export const BP_BAND = { key: 'bp', label: 'Blood pressure', unit: 'mmHg', min: 40, max: 220, major: 40, minor: 20, normal: [90, 129], height: 140 }
export const GCS_BAND = { key: 'gcs', label: 'GCS', unit: '/15', min: 3, max: 15, major: 3, minor: 1, normal: [15, 15], height: 120 }

// Glasgow Coma Scale total, only when eye, verbal and motor are all recorded.
export function gcsTotal(r = {}) {
  const e = Number(r.gcsEye), v = Number(r.gcsVerbal), m = Number(r.gcsMotor)
  if (![e, v, m].every((n) => Number.isFinite(n) && n > 0)) return null
  return e + v + m
}

// NEWS2 (Royal College of Physicians, SpO₂ scale 1). Returns null unless respiration, SpO₂,
// systolic BP, pulse and temperature are all recorded. Consciousness and supplemental oxygen
// count only when recorded (`consciousness` other than 'A' scores 3; `onOxygen` scores 2).
export function news2(r = {}) {
  if (r.pregnant || r.newsExcluded || (r.age != null && r.age < 16)) return null
  const need = ['respiratoryRate', 'oxygen', 'systolic', 'pulse', 'temperature']
  if (need.some((k) => r[k] == null || r[k] === '' || Number.isNaN(Number(r[k])))) return null
  const rr = Number(r.respiratoryRate), sp = Number(r.oxygen), sbp = Number(r.systolic), hr = Number(r.pulse), t = Number(r.temperature)
  const parts = {
    respiration: rr <= 8 ? 3 : rr <= 11 ? 1 : rr <= 20 ? 0 : rr <= 24 ? 2 : 3,
    oxygen: sp <= 91 ? 3 : sp <= 93 ? 2 : sp <= 95 ? 1 : 0,
    air: r.onOxygen === true || r.onOxygen === 'yes' || r.onOxygen === 'on' ? 2 : 0,
    systolic: sbp <= 90 ? 3 : sbp <= 100 ? 2 : sbp <= 110 ? 1 : sbp <= 219 ? 0 : 3,
    pulse: hr <= 40 ? 3 : hr <= 50 ? 1 : hr <= 90 ? 0 : hr <= 110 ? 1 : hr <= 130 ? 2 : 3,
    // ACVPU when recorded; otherwise a GCS below 15 counts as reduced consciousness.
    consciousness: r.consciousness ? (r.consciousness !== 'A' ? 3 : 0) : (gcsTotal(r) != null && gcsTotal(r) < 15 ? 3 : 0),
    temperature: t <= 35 ? 3 : t <= 36 ? 1 : t <= 38 ? 0 : t <= 39 ? 1 : 2,
  }
  const score = Object.values(parts).reduce((a, b) => a + b, 0)
  const single3 = Object.values(parts).some((v) => v === 3)
  const risk = score >= 7 ? 'high' : score >= 5 ? 'medium' : single3 ? 'low-medium' : 'low'
  const response = {
    high: 'Emergency assessment by a clinical team with critical-care skills. Continuous monitoring.',
    medium: 'Urgent review by a doctor. Observations at least hourly.',
    'low-medium': 'Urgent ward-based review by a doctor. Observations at least hourly.',
    low: score === 0 ? 'Routine observations at least 12-hourly.' : 'Inform the nurse in charge. Observations at least 4–6-hourly.',
  }[risk]
  return { score, risk, parts, response, hours: risk === 'high' ? 0 : risk === 'low' ? (score === 0 ? 12 : 4) : 1 }
}

// When the next observations are due after a reading, from its NEWS2 frequency (default 4-hourly).
export function nextObsDue(rows = []) {
  const last = rows.at(-1)
  if (!last) return null
  const score = news2(last)
  const hours = score ? Math.max(score.hours, score.risk === 'high' ? 0.25 : 1) : 4
  return { at: Date.parse(last.at) + hours * 3600000, hours, score }
}

// ---- Plain-language reading of the charts (rules only, no AI) ----
const when = (t) => new Date(t).toLocaleString('en-GB', { timeZone: 'Africa/Lagos', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const span = (ms) => { const h = Math.round(ms / 3600000); return h >= 48 ? `${Math.round(h / 24)} days` : `${h} h` }
const TREND = { temperature: 0.3, pulse: 8, respiratoryRate: 3, systolic: 10, oxygen: 2, gcs: 1 }

function describeSeries({ key, label, unit, normal, rows, read = (r) => r[key], isOut, fmt = (v) => v, show }) {
  const pts = rows.map((r) => ({ t: Date.parse(r.at), v: read(r), r })).filter((p) => p.v != null && !Number.isNaN(Number(p.v)))
  if (!pts.length) return null
  const first = pts[0], last = pts.at(-1)
  const out = (p) => (isOut ? isOut(p.r) : Number(p.v) < normal[0] || Number(p.v) > normal[1])
  const nowOut = out(last)
  const high = isOut ? nowOut : Number(last.v) > normal[1]
  const lastAbnormal = [...pts].reverse().find(out)
  const change = Number(last.v) - Number(first.v)
  const moved = pts.length > 1 && Math.abs(change) >= TREND[key]
  const trend = !moved ? (pts.length > 1 ? `steady around ${fmt(last.v)}${unit}` : `${fmt(last.v)}${unit}`)
    : `${change > 0 ? 'rising' : 'coming down'} from ${fmt(first.v)} to ${fmt(last.v)}${unit} over ${span(last.t - first.t)}`
  const status = nowOut ? (key === 'gcs' ? 'reduced' : high ? 'above normal' : 'below normal') : 'within normal'
  const since = !nowOut && lastAbnormal ? `; last abnormal reading ${show ? show(lastAbnormal.r) : `${fmt(lastAbnormal.v)}${unit}`} on ${when(lastAbnormal.t)}` : ''
  // Worse when moving away from normal while abnormal.
  const worsening = nowOut && moved && ((high && change > 0) || (!high && change < 0) || (key === 'gcs' && change < 0))
  return { key, label, level: nowOut ? (worsening ? 'alert' : 'warn') : 'ok', text: `${status}, ${trend}${since}${worsening ? '. Getting worse' : ''}.` }
}

export function interpretVitals(rows = []) {
  if (!rows.length) return []
  const panel = (k) => VITAL_PANELS.find((p) => p.key === k)
  const items = [
    describeSeries({ key: 'temperature', label: 'Temperature', unit: ' °C', normal: panel('temperature').normal, rows }),
    describeSeries({ key: 'pulse', label: 'Pulse', unit: '/min', normal: panel('pulse').normal, rows }),
    describeSeries({ key: 'respiratoryRate', label: 'Respiration', unit: '/min', normal: panel('respiratoryRate').normal, rows }),
    describeSeries({ key: 'systolic', label: 'Blood pressure', unit: '', normal: [90, 129], rows, isOut: (r) => outOfRange(panel('bp'), r),
      fmt: (v) => v, read: (r) => r.systolic, show: (r) => `${r.systolic}/${r.diastolic ?? '?'} mmHg` }),
    describeSeries({ key: 'oxygen', label: 'SpO₂', unit: '%', normal: [95, 100], rows }),
    describeSeries({ key: 'gcs', label: 'Glasgow Coma Scale', unit: '/15', normal: [15, 15], rows, read: (r) => r.gcs ?? gcsTotal(r) }),
  ].filter(Boolean)
  // BP reads better as systolic/diastolic pairs.
  const bp = items.find((i) => i.key === 'systolic')
  if (bp) {
    const withBp = rows.filter((r) => r.systolic != null)
    const f = withBp[0], l = withBp.at(-1)
    const category=pressureCategory(l)
    if (category.startsWith('Urgent')) bp.level='alert'
    bp.text = bp.text.replace(/^[^,]+/, category).replace(new RegExp(`from ${f.systolic} to ${l.systolic}`), `from ${f.systolic}/${f.diastolic ?? '?'} to ${l.systolic}/${l.diastolic ?? '?'} mmHg`)
      .replace(new RegExp(`around ${l.systolic}(?!/)`), `around ${l.systolic}/${l.diastolic ?? '?'} mmHg`)
  }
  const scores = rows.map((r) => ({ t: Date.parse(r.at), s: news2(r) })).filter((x) => x.s)
  if (scores.length) {
    const now = scores.at(-1), worst = scores.reduce((a, b) => (b.s.score > a.s.score ? b : a))
    items.unshift({ key: 'news', label: 'NEWS2', level: now.s.risk === 'low' ? 'ok' : now.s.risk === 'high' ? 'alert' : 'warn',
      text: `${now.s.score} now (${now.s.risk.replace('-', '–')} risk)${worst.s.score > now.s.score ? `, highest ${worst.s.score} on ${when(worst.t)}` : ''}. ${now.s.response}` })
  }
  // A fall of 2 or more GCS points is a neurological emergency, whatever the absolute value.
  const g = items.find((i) => i.key === 'gcs')
  const gcsRows = rows.map((r) => r.gcs ?? gcsTotal(r)).filter((v) => v != null)
  if (g && gcsRows.length > 1) {
    const best = Math.max(...gcsRows.slice(0, -1)), last = gcsRows.at(-1)
    if (best - last >= 2) { g.level = 'alert'; g.text += ` Fell ${best - last} points from ${best}: urgent medical review.` }
  }
  return items
}

export function interpretPartograph(entries = [], lines = {}) {
  const items = []
  const take = (k) => entries.filter((e) => e.reading?.[k] != null && e.reading[k] !== '')
  const cx = take('cervix').filter((e) => Date.parse(e.actualAt) >= Date.parse(lines.start || 0))
  if (cx.length >= 2) {
    const f = cx[0], l = cx.at(-1)
    const hours = (Date.parse(l.actualAt) - Date.parse(f.actualAt)) / 3600000
    const rate = hours > 0 ? (l.reading.cervix - f.reading.cervix) / hours : 0
    items.push({ key: 'cervix', label: 'Cervix', level: lines.crossedAction ? 'alert' : lines.crossedAlert ? 'warn' : 'ok',
      text: `${f.reading.cervix} → ${l.reading.cervix} cm in ${span(hours * 3600000)} (${rate.toFixed(1)} cm/h; expected at least 1 cm/h). ${lines.crossedAction ? 'At or past the action line: needs obstetric decision now.' : lines.crossedAlert ? 'Right of the alert line: slower than expected, review.' : 'On or left of the alert line.'}` })
  } else if (take('cervix').length) items.push({ key: 'cervix', label: 'Cervix', level: 'ok', text: `${take('cervix').at(-1).reading.cervix} cm. The alert line starts at 4 cm.` })
  const ds = take('descent')
  if (ds.length >= 2) items.push({ key: 'descent', label: 'Descent', level: 'ok', text: `head ${ds[0].reading.descent}/5 → ${ds.at(-1).reading.descent}/5 palpable above the brim${ds.at(-1).reading.descent < ds[0].reading.descent ? ', descending' : ', not yet descending'}.` })
  const fh = take('fhr')
  if (fh.length) {
    const v = fh.map((e) => Number(e.reading.fhr)), bad = fh.filter((e) => fhrConcern(e.reading.fhr))
    items.push({ key: 'fhr', label: 'Fetal heart', level: fhrConcern(v.at(-1)) ? 'alert' : bad.length ? 'warn' : 'ok',
      text: `${Math.min(...v)}–${Math.max(...v)}/min, last ${v.at(-1)}/min${bad.length ? `; ${bad.length} reading${bad.length > 1 ? 's' : ''} outside 110–160` : ', all within 110–160'}.` })
  }
  const ct = take('contractions')
  if (ct.length) {
    const r = ct.at(-1).reading, s = Number(r.contractionSeconds || 0)
    const strength = s > 40 ? 'strong (over 40 s)' : s >= 20 ? 'moderate (20–40 s)' : s ? 'mild (under 20 s)' : 'duration not recorded'
    items.push({ key: 'contractions', label: 'Contractions', level: Number(r.contractions) > 5 ? 'alert' : Number(r.contractions) < 3 ? 'warn' : 'ok',
      text: `${r.contractions} in 10 min, ${strength}${Number(r.contractions) < 3 ? '. Fewer than 3 in 10 min in active labour may mean inadequate contractions' : Number(r.contractions) > 5 ? '. More than 5 in 10 min: check for hyperstimulation' : ''}.` })
  }
  const liq = take('liquor').at(-1)?.reading.liquor
  const mould = take('moulding').at(-1)?.reading.moulding
  if (liq || mould) {
    const code = String(liq || '').trim().charAt(0)
    items.push({ key: 'liquor', label: 'Liquor · moulding', level: ['M', 'B'].includes(code) || mould === '+++' ? 'alert' : 'ok',
      text: `${liq ? `liquor ${liq}` : 'liquor not recorded'}${code === 'M' ? ' (meconium: watch the fetal heart closely)' : code === 'B' ? ' (blood-stained)' : ''}; moulding ${mould || 'not recorded'}${mould === '+++' ? ' (severe: consider obstruction)' : ''}.` })
  }
  const bp = take('systolic').at(-1)?.reading, t = take('temperature').at(-1)?.reading.temperature
  if (bp || t != null) {
    const hiBp = bp && (bp.systolic >= 140 || bp.diastolic >= 90), fever = t != null && Number(t) >= 37.5
    const urgent = bp && pressureCategory({...bp,pregnant:true}).startsWith('Urgent')
    items.push({ key: 'mother', label: 'Mother', level: urgent ? 'alert' : hiBp || fever ? 'warn' : 'ok',
      text: `${bp ? `BP ${bp.systolic}/${bp.diastolic ?? '?'}${urgent ? ' (urgent pregnancy review)' : hiBp ? ' (raised: check for pre-eclampsia)' : ''}` : 'BP not recorded'}${t != null ? `, temperature ${t} °C${fever ? ' (raised)' : ''}` : ''}.` })
  }
  return items
}
