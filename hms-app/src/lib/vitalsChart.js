// Vital-sign series for the ward TPR/BP chart and the partograph.
// Structured `vitals` are used when present; older free-text observations
// ("T 36.8, P 89, R 30, BP 190/130, SpO2 100%") are parsed so they chart too.

export const VITAL_PANELS = [
  { key: 'temperature', label: 'Temperature', unit: '°C', min: 35, max: 41, normal: [36.1, 37.5] },
  { key: 'pulse', label: 'Pulse', unit: '/min', min: 40, max: 160, normal: [60, 100] },
  { key: 'respiratoryRate', label: 'Respiration', unit: '/min', min: 5, max: 45, normal: [12, 20] },
  { key: 'bp', label: 'Blood pressure', unit: 'mmHg', min: 40, max: 240, normal: [90, 140] },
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
  if (panel.key === 'bp') return row.systolic != null && (row.systolic > 160 || row.systolic < 90 || (row.diastolic ?? 0) > 100)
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
