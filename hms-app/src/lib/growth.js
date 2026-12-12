// Growth charts on the WHO Child Growth Standards (0–5 y) and WHO Growth Reference (5–19 y).
// The LMS tables are passed in (lib/whoGrowthData.js, loaded lazily by the chart) so this file stays small and testable.

export const DAYS_PER_MONTH = 30.4375
const DAYS_PER_YEAR = 365.25

export function ageInDays(dob, at) {
  if (!dob || !at) return null
  const d = (Date.parse(at) - Date.parse(dob)) / 86400000
  return Number.isFinite(d) && d >= 0 ? d : null
}

export function ageLabel(days) {
  if (days == null) return ''
  if (days < 7) return 'birth'
  if (days < 91) return `${Math.floor(days / 7)} weeks`
  const months = Math.floor(days / DAYS_PER_MONTH)
  if (months < 24) return `${months} months`
  const years = Math.floor(days / DAYS_PER_YEAR)
  const rest = Math.floor((days - years * DAYS_PER_YEAR) / DAYS_PER_MONTH)
  return rest ? `${years} y ${rest} m` : `${years} years`
}

// L, M, S at x by linear interpolation; null outside the table.
export function lmsAt(table, x) {
  if (!table || x == null) return null
  const xs = table.x
  if (x < xs[0] - 1e-9 || x > xs.at(-1) + 1e-9) return null
  let i = xs.findIndex((v) => v >= x)
  if (i <= 0) i = 1
  const a = i - 1, f = xs[i] === xs[a] ? 0 : (x - xs[a]) / (xs[i] - xs[a])
  const mix = (k) => table[k][a] + (table[k][i] - table[k][a]) * f
  return { L: mix('L'), M: mix('M'), S: mix('S') }
}

export function valueAtZ({ L, M, S }, z) {
  return Math.abs(L) < 1e-9 ? M * Math.exp(S * z) : M * Math.pow(1 + L * S * z, 1 / L)
}

// WHO z-score; weight-based indicators use the WHO restricted method beyond ±3 SD.
export function zScore(lms, y, { restricted = false } = {}) {
  if (!lms || !(y > 0)) return null
  const { L, M, S } = lms
  const z = Math.abs(L) < 1e-9 ? Math.log(y / M) / S : (Math.pow(y / M, L) - 1) / (L * S)
  if (!restricted || Math.abs(z) <= 3) return z
  if (z > 3) { const sd3 = valueAtZ(lms, 3), sd23 = sd3 - valueAtZ(lms, 2); return 3 + (y - sd3) / sd23 }
  const sd3 = valueAtZ(lms, -3), sd23 = valueAtZ(lms, -2) - sd3
  return -3 + (y - sd3) / sd23
}

// Standard normal CDF (Abramowitz–Stegun 7.1.26), as a percentile.
export function percentile(z) {
  if (z == null) return null
  const t = 1 / (1 + 0.3275911 * Math.abs(z) / Math.SQRT2)
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-(z * z) / 2)
  return 50 * (1 + Math.sign(z) * erf)
}

export const GROWTH_INDICATORS = [
  { key: 'wfa', label: 'Weight-for-age', short: 'Weight', unit: 'kg', y: 'weightKg', x: 'age', maxDays: 10 * DAYS_PER_YEAR, restricted: true },
  { key: 'lhfa', label: 'Length/height-for-age', short: 'Length/height', unit: 'cm', y: 'lengthCm', x: 'age', maxDays: 19 * DAYS_PER_YEAR },
  { key: 'wflh', label: 'Weight-for-length/height', short: 'Weight-for-length', unit: 'kg', y: 'weightKg', x: 'length', maxDays: 5 * DAYS_PER_YEAR, restricted: true },
  { key: 'bfa', label: 'BMI-for-age', short: 'BMI', unit: 'kg/m²', y: 'bmi', x: 'age', maxDays: 19 * DAYS_PER_YEAR, restricted: true },
  { key: 'hcfa', label: 'Head circumference-for-age', short: 'Head', unit: 'cm', y: 'headCm', x: 'age', maxDays: 5 * DAYS_PER_YEAR },
]

// Which WHO table applies at this age (days) for an indicator.
export function tableFor(data, key, sex, days, { lengthCm } = {}) {
  const s = sex === 'male' ? 'm' : 'f'
  const under5 = days <= 1856
  if (key === 'wfa') return under5 ? data[`wfa_${s}`] : data[`wfa510_${s}`]
  if (key === 'lhfa') return under5 ? data[`lhfa_${s}`] : data[`hfa519_${s}`]
  if (key === 'bfa') return under5 ? data[`bfa_${s}`] : data[`bmi519_${s}`]
  if (key === 'hcfa') return under5 ? data[`hcfa_${s}`] : null
  if (key === 'wflh') {
    if (!under5) return null
    // WHO: weight-for-length under 2 years, weight-for-height from 2 years (where the length falls inside the table).
    const wfl = data[`wfl_${s}`], wfh = data[`wfh_${s}`]
    if (days < 730.5) return lengthCm == null || lengthCm <= wfl.x.at(-1) ? wfl : wfh
    return lengthCm == null || lengthCm >= wfh.x[0] ? wfh : wfl
  }
  return null
}

// WHO rule: lying length under 2 years, standing height from 2 years; 0.7 cm correction when measured the other way.
export function correctedLength(m, days) {
  if (m.lengthCm == null || m.lengthCm === '') return null
  const v = Number(m.lengthCm)
  if (m.position === 'standing' && days < 730.5) return v + 0.7
  if (m.position === 'lying' && days >= 730.5) return v - 0.7
  return v
}

export function measurementPoints(measurements, { dob, sex }, data) {
  return [...(measurements || [])].sort((a, b) => a.at.localeCompare(b.at)).map((m) => {
    const days = ageInDays(dob, m.at)
    const length = days == null ? null : correctedLength(m, days)
    const weight = m.weightKg != null && m.weightKg !== '' ? Number(m.weightKg) : null
    const values = {
      weightKg: weight, lengthCm: length, headCm: m.headCm != null && m.headCm !== '' ? Number(m.headCm) : null,
      bmi: weight && length ? weight / ((length / 100) ** 2) : null,
    }
    const z = {}
    if (days != null && data) for (const ind of GROWTH_INDICATORS) {
      const y = values[ind.y]
      if (y == null || days > ind.maxDays) continue
      const x = ind.x === 'age' ? days : length
      if (x == null) continue
      const table = tableFor(data, ind.key, sex, days, { lengthCm: length })
      const lms = lmsAt(table, x)
      if (lms) z[ind.key] = zScore(lms, y, { restricted: ind.restricted })
    }
    return { ...m, days, values, z }
  })
}

// WHO classification by z-score, in plain words.
export function classify(key, z, days) {
  if (z == null) return null
  const under5 = days <= 1856
  const r = (level, text) => ({ level, text })
  if (key === 'wfa') return z < -3 ? r('alert', 'severely underweight') : z < -2 ? r('warn', 'underweight') : z > 2 ? r('warn', 'heavy for age: check weight-for-length or BMI') : r('ok', 'normal weight for age')
  if (key === 'lhfa') return z < -3 ? r('alert', 'severely stunted (short for age)') : z < -2 ? r('warn', 'stunted (short for age)') : z > 3 ? r('warn', 'very tall: rarely a problem, consider endocrine causes if unexpected') : r('ok', 'normal length/height for age')
  if (key === 'wflh' || (key === 'bfa' && under5)) return z < -3 ? r('alert', 'severe wasting (severe acute malnutrition range)') : z < -2 ? r('warn', 'wasted (moderate acute malnutrition range)') : z > 3 ? r('warn', 'obese') : z > 2 ? r('warn', 'overweight') : z > 1 ? r('warn', 'possible risk of overweight') : r('ok', key === 'bfa' ? 'normal BMI for age' : 'normal weight for length')
  if (key === 'bfa') return z < -3 ? r('alert', 'severe thinness') : z < -2 ? r('warn', 'thinness') : z > 2 ? r('warn', 'obesity') : z > 1 ? r('warn', 'overweight') : r('ok', 'normal BMI for age')
  if (key === 'hcfa') return z < -3 ? r('alert', 'very small head (microcephaly range): refer') : z < -2 ? r('warn', 'small head for age: measure again and review') : z > 3 ? r('alert', 'very large head (macrocephaly range): refer') : z > 2 ? r('warn', 'large head for age: measure again and review') : r('ok', 'normal head size for age')
  return null
}

const ord = (n) => { const v = Math.round(n); const s = v % 100 >= 11 && v % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][v % 10] || 'th'; return `${v}${s}` }
export const centileText = (z) => { const p = percentile(z); return p < 0.1 ? 'below the 0.1st centile' : p > 99.9 ? 'above the 99.9th centile' : `${ord(p)} centile` }

// Plain-language reading of every indicator: latest position, WHO class and the trend since the previous measurement.
export function interpretGrowth(points) {
  const items = []
  for (const ind of GROWTH_INDICATORS) {
    const pts = points.filter((p) => p.z[ind.key] != null)
    if (!pts.length) continue
    const last = pts.at(-1), z = last.z[ind.key]
    const cls = classify(ind.key, z, last.days)
    let trend = '', level = cls.level
    if (pts.length > 1) {
      const first = pts[0], prev = pts.at(-2)
      const drop = z - first.z[ind.key], step = z - prev.z[ind.key]
      // Crossing two major centile lines (about 1.33 SD) is a recognised warning sign; one line (0.67 SD) is worth watching.
      if (drop <= -1.33) { trend = `; has fallen ${Math.abs(drop).toFixed(1)} SD since ${first.days < 7 ? 'birth' : ageLabel(first.days)} (crossed two or more centile lines downward)`; if (level === 'ok') level = 'warn' }
      else if (drop >= 1.33 && (ind.key === 'wflh' || ind.key === 'bfa' || ind.key === 'wfa')) { trend = `; has risen ${drop.toFixed(1)} SD since ${first.days < 7 ? 'birth' : ageLabel(first.days)} (crossed two or more centile lines upward)`; if (level === 'ok') level = 'warn' }
      else if (step <= -0.67) trend = `; down ${Math.abs(step).toFixed(1)} SD since the last measurement`
      else trend = '; following its centile line'
      if (ind.key === 'wfa' && last.values.weightKg != null && prev.values.weightKg != null && last.values.weightKg <= prev.values.weightKg && last.days < 730) {
        trend += `. No weight gain since ${ageLabel(prev.days)} (${prev.values.weightKg} → ${last.values.weightKg} kg): growth faltering`
        level = level === 'alert' ? 'alert' : 'warn'
      }
    }
    const v = last.values[ind.y]
    items.push({ key: ind.key, label: ind.label, level,
      text: `${ind.y === 'bmi' ? v.toFixed(1) : v} ${ind.unit} at ${ageLabel(last.days)}: z ${z >= 0 ? '+' : ''}${z.toFixed(1)}, ${centileText(z)}, ${cls.text}${trend}.` })
  }
  return items
}

// Age window for the chart, following the WHO chart sheets (0–6 months, 0–2 y, 2–5 y, 5–19 y).
export function chartWindow(key, days) {
  if (key === 'wflh') return days < 730.5 ? { from: 45, to: 110 } : { from: 65, to: 120 }
  const Y = DAYS_PER_YEAR
  if (days < 182) return { from: 0, to: 182.6 }
  if (days < 730.5) return { from: 0, to: 730.5 }
  if (days <= 1856 || key === 'hcfa') return { from: 730.5, to: 1856 }
  return { from: 5 * Y, to: key === 'wfa' ? 10 * Y : 19 * Y }
}

// Growth charts apply to children and adolescents (WHO standards/reference cover 0–19 years).
export function isChild(dob, at = new Date().toISOString()) {
  const d = ageInDays(dob, at)
  return d != null && d <= 19 * DAYS_PER_YEAR
}
