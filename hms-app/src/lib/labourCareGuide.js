// WHO Labour Care Guide (2020): an alternative to the modified WHO partograph. No alert/action lines:
// each observation has an alert threshold, and cervical progress is judged by the time spent at each
// dilatation in the active first stage (from 5 cm). Hospitals choose it in Ward settings.

export const LABOUR_CHARTS = [
  ['who', 'WHO partograph (alert and action lines)'],
  ['lcg', 'WHO Labour Care Guide (2020)'],
]

// Which chart a labour uses: the method fixed when the labour was started wins (so changing the
// setting never changes a chart half-way), then the ward's choice, then the hospital's, then the partograph.
export function labourChartFor({ entries = [], ward, wards = [], hospitalDefault } = {}) {
  const started = entries.find((e) => e.start?.method)?.start.method
  if (started === 'who' || started === 'lcg') return started
  // Readings recorded before this option existed were all on the partograph.
  if (entries.length) return 'who'
  const own = wards.find((w) => w.name === ward)?.labourChart
  if (own === 'who' || own === 'lcg') return own
  return hospitalDefault === 'lcg' ? 'lcg' : 'who'
}

// Hours at a dilatation that trigger an alert (active first stage). Second stage: 3 h if no previous birth, 2 h otherwise.
export const LCG_CERVIX_HOURS = { 5: 6, 6: 5, 7: 3, 8: 2.5, 9: 2 }
export const LCG_SECOND_STAGE_HOURS = (para) => (Number(para) > 0 ? 2 : 3)

// Alert rule per observation, as printed on the WHO Labour Care Guide. Returns true when the value needs action.
export const LCG_ALERTS = {
  companion: (v) => v === 'N',
  painRelief: (v) => v === 'N',
  oralFluid: (v) => v === 'N',
  posture: (v) => v === 'SP',
  fhr: (v) => v != null && (Number(v) < 110 || Number(v) >= 160),
  fhrDecel: (v) => v === 'L',
  liquor: (v) => /^(M\+\+\+|B)/.test(String(v || '')),
  fetalPosition: (v) => v === 'P' || v === 'T',
  caput: (v) => v === '+++',
  moulding: (v) => v === '+++',
  pulse: (v) => v != null && (Number(v) < 60 || Number(v) >= 120),
  systolic: (v) => v != null && (Number(v) < 80 || Number(v) >= 140),
  diastolic: (v) => v != null && Number(v) >= 90,
  temperature: (v) => v != null && (Number(v) < 35 || Number(v) >= 37.5),
  urineProtein: (v) => /^(\+\+|\+\+\+)/.test(String(v || '')),
  urineAcetone: (v) => /^(\+\+|\+\+\+)/.test(String(v || '')),
  contractions: (v) => v != null && (Number(v) <= 2 || Number(v) > 5),
  contractionSeconds: (v) => v != null && Number(v) > 0 && (Number(v) < 20 || Number(v) > 60),
}

export const LCG_LABELS = {
  companion: 'Companion', painRelief: 'Pain relief', oralFluid: 'Oral fluid', posture: 'Posture',
  fhr: 'Baseline FHR', fhrDecel: 'FHR deceleration', liquor: 'Amniotic fluid', fetalPosition: 'Fetal position', caput: 'Caput', moulding: 'Moulding',
  pulse: 'Pulse', systolic: 'Systolic BP', diastolic: 'Diastolic BP', temperature: 'Temperature °C', urineProtein: 'Urine protein', urineAcetone: 'Urine acetone',
  contractions: 'Contractions /10 min', contractionSeconds: 'Duration (s)', cervix: 'Cervix (cm)', descent: 'Descent (/5)',
}
export const LCG_THRESHOLD_TEXT = {
  companion: 'N', painRelief: 'N', oralFluid: 'N', posture: 'SP (supine)', fhr: '<110 or ≥160', fhrDecel: 'L (late)', liquor: 'M+++ or B',
  fetalPosition: 'P or T', caput: '+++', moulding: '+++', pulse: '<60 or ≥120', systolic: '<80 or ≥140', diastolic: '≥90',
  temperature: '<35.0 or ≥37.5', urineProtein: 'P++', urineAcetone: 'A++', contractions: '≤2 or >5', contractionSeconds: '<20 or >60',
  cervix: 'time at a dilatation: 5 cm ≥6 h, 6 cm ≥5 h, 7 cm ≥3 h, 8 cm ≥2.5 h, 9 cm ≥2 h',
}

// Time spent at the current dilatation, measured from the first examination that found it.
export function cervixProgress(entries = [], now = Date.now()) {
  const exams = entries.filter((e) => e.reading?.cervix != null && e.reading.cervix !== '')
    .map((e) => ({ at: Date.parse(e.actualAt), cm: Number(e.reading.cervix) })).sort((a, b) => a.at - b.at)
  if (!exams.length) return null
  const last = exams.at(-1)
  const cm = Math.floor(last.cm)
  const since = exams.find((e) => Math.floor(e.cm) === cm && !exams.some((x) => x.at > e.at && Math.floor(x.cm) < cm))?.at ?? last.at
  const active = exams.find((e) => e.cm >= 5)
  const fullAt = exams.find((e) => e.cm >= 10)?.at ?? null
  const hours = (now - since) / 3600000
  const limit = LCG_CERVIX_HOURS[cm]
  return { cm: last.cm, since, hours, limit: limit ?? null, alert: limit != null && hours >= limit, activeFrom: active?.at ?? null, fullAt }
}

const CODE_ALERT_TEXT = {
  companion: 'No companion', painRelief: 'No pain relief', oralFluid: 'No oral fluid', posture: 'Lying supine',
  fhrDecel: 'Late FHR decelerations', fetalPosition: (v) => (v === 'P' ? 'Occipito-posterior position' : 'Transverse position'),
}
const alertText = (key, v) => {
  const t = CODE_ALERT_TEXT[key]
  if (t) return typeof t === 'function' ? t(v) : t
  return `${LCG_LABELS[key]} ${v} (alert ${LCG_THRESHOLD_TEXT[key]})`
}

// Every alert on the chart, newest first, plus the cervix/second-stage time check.
export function lcgAlerts(entries = [], { para = 0, now = Date.now() } = {}) {
  const out = []
  for (const e of [...entries].sort((a, b) => b.actualAt.localeCompare(a.actualAt))) {
    for (const [key, rule] of Object.entries(LCG_ALERTS)) {
      const v = e.reading?.[key]
      if (v != null && v !== '' && rule(v)) out.push({ key, at: e.actualAt, value: v, text: alertText(key, v) })
    }
  }
  const cx = cervixProgress(entries, now)
  if (cx?.fullAt) {
    const h = (now - cx.fullAt) / 3600000, limit = LCG_SECOND_STAGE_HOURS(para)
    if (h >= limit) out.unshift({ key: 'second', at: new Date(cx.fullAt).toISOString(), value: h, text: `Second stage ${h.toFixed(1)} h (alert at ${limit} h${Number(para) > 0 ? '' : ' for a first birth'})` })
  } else if (cx?.alert) {
    out.unshift({ key: 'cervix', at: new Date(cx.since).toISOString(), value: cx.cm, text: `Cervix ${cx.cm} cm for ${cx.hours.toFixed(1)} h (alert at ${cx.limit} h at ${Math.floor(cx.cm)} cm)` })
  }
  return out
}

// Plain-language reading, same shape as interpretPartograph.
export function interpretLcg(entries = [], { para = 0, now = Date.now() } = {}) {
  if (!entries.length) return []
  const items = []
  const cx = cervixProgress(entries, now)
  if (cx) {
    const text = cx.fullAt ? `fully dilated since ${new Date(cx.fullAt).toLocaleTimeString('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' })}; second-stage alert at ${LCG_SECOND_STAGE_HOURS(para)} h.`
      : cx.cm < 5 ? `${cx.cm} cm: not yet in the active first stage (the Labour Care Guide starts at 5 cm).`
        : `${cx.cm} cm for ${cx.hours.toFixed(1)} h${cx.limit ? ` (alert at ${cx.limit} h at this dilatation)` : ''}.${cx.alert ? ' Slow progress: review, shared decision on the plan.' : ''}`
    items.push({ key: 'cervix', label: 'Cervix', level: cx.alert ? 'alert' : 'ok', text })
  }
  const alerts = lcgAlerts(entries, { para, now }).filter((a) => a.key !== 'cervix' && a.key !== 'second')
  const latestAt = [...entries].sort((a, b) => b.actualAt.localeCompare(a.actualAt))[0].actualAt
  const current = alerts.filter((a) => a.at === latestAt)
  items.push({ key: 'alerts', label: 'Alerts', level: current.length ? 'alert' : alerts.length ? 'warn' : 'ok',
    text: current.length ? `latest assessment: ${current.map((a) => a.text).join('; ')}. Record the action taken under Assessment and Plan.`
      : alerts.length ? `${alerts.length} earlier alert${alerts.length > 1 ? 's' : ''}, none in the latest assessment.` : 'no observation is outside the Labour Care Guide thresholds.' })
  const care = [...entries].reverse().find((e) => ['companion', 'painRelief', 'oralFluid', 'posture'].some((k) => e.reading?.[k]))?.reading
  if (care) items.push({ key: 'care', label: 'Supportive care', level: ['companion', 'painRelief', 'oralFluid'].some((k) => care[k] === 'N') || care.posture === 'SP' ? 'warn' : 'ok',
    text: `companion ${care.companion || '-'}, pain relief ${care.painRelief || '-'}, oral fluid ${care.oralFluid || '-'}, posture ${care.posture === 'MO' ? 'mobile' : care.posture === 'SP' ? 'supine' : '-'}.` })
  return items
}
