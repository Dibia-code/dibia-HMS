import test from 'node:test'
import assert from 'node:assert/strict'
import { WHO_LMS } from '../src/lib/whoGrowthData.js'
import { interpretGrowth, lmsAt, measurementPoints, percentile, tableFor, valueAtZ, zScore } from '../src/lib/growth.js'

test('WHO tables reproduce published cut-offs', () => {
  const birthBoy = lmsAt(WHO_LMS.wfa_m, 0)
  assert.equal(Math.round(valueAtZ(birthBoy, -2) * 10) / 10, 2.5) // WHO boys birth weight -2 SD
  assert.equal(Math.round(valueAtZ(birthBoy, 0) * 10) / 10, 3.3)
  const girl12 = lmsAt(WHO_LMS.lhfa_f, 365) // girls length at 12 months: median 74.0 cm
  assert.equal(Math.round(girl12.M), 74)
  assert.ok(Math.abs(zScore(birthBoy, birthBoy.M)) < 1e-9)
  assert.ok(Math.abs(percentile(0) - 50) < 1e-6 && Math.abs(percentile(-2) - 2.28) < 0.01)
  // Restricted method beyond -3 SD stays monotonic.
  assert.ok(zScore(birthBoy, 1.5, { restricted: true }) < zScore(birthBoy, 1.8, { restricted: true }))
  assert.equal(tableFor(WHO_LMS, 'wflh', 'female', 400, { lengthCm: 75 }), WHO_LMS.wfl_f)
  assert.equal(tableFor(WHO_LMS, 'wfa', 'male', 2500), WHO_LMS.wfa510_m)
})

test('growth reading in plain words', () => {
  const pts = measurementPoints([
    { at: '2025-02-14', weightKg: 3.2, lengthCm: 49.1, headCm: 33.9, position: 'lying' },
    { at: '2025-08-14', weightKg: 7.3, lengthCm: 65.7, position: 'lying' },
    { at: '2026-02-14', weightKg: 8.0, lengthCm: 72.5, position: 'lying' },
    { at: '2026-06-14', weightKg: 7.9, lengthCm: 74.5, position: 'lying' },
  ], { dob: '2025-02-14', sex: 'female' }, WHO_LMS)
  const items = Object.fromEntries(interpretGrowth(pts).map((i) => [i.key, i]))
  assert.match(items.wfa.text, /growth faltering/)
  assert.equal(items.wfa.level, 'warn')
  assert.match(items.lhfa.text, /centile/)
})
