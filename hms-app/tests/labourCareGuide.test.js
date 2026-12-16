import test from 'node:test'
import assert from 'node:assert/strict'
import { cervixProgress, interpretLcg, labourChartFor, lcgAlerts } from '../src/lib/labourCareGuide.js'

const at = (h) => new Date(Date.parse('2026-12-16T06:00:00Z') + h * 3600000).toISOString()

test('chart method: started labour keeps its method; then ward, then hospital', () => {
  assert.equal(labourChartFor({}), 'who')
  assert.equal(labourChartFor({ hospitalDefault: 'lcg' }), 'lcg')
  assert.equal(labourChartFor({ hospitalDefault: 'lcg', ward: 'Labour', wards: [{ name: 'Labour', labourChart: 'who' }] }), 'who')
  assert.equal(labourChartFor({ entries: [{ start: { method: 'lcg' } }], hospitalDefault: 'who' }), 'lcg')
})

test('Labour Care Guide thresholds', () => {
  const entries = [
    { actualAt: at(0), reading: { cervix: 6, fhr: 140, contractions: 3, contractionSeconds: 40, companion: 'Y' } },
    { actualAt: at(4), reading: { cervix: 6, fhr: 165, fhrDecel: 'L', contractions: 2, systolic: 142, posture: 'SP' } },
  ]
  const cx = cervixProgress(entries, Date.parse(at(5.5)))
  assert.equal(cx.limit, 5)
  assert.equal(cx.alert, true) // 6 cm for 5.5 h: alert at 5 h
  const keys = lcgAlerts(entries, { now: Date.parse(at(5.5)) }).map((a) => a.key)
  for (const k of ['cervix', 'fhr', 'fhrDecel', 'contractions', 'systolic', 'posture']) assert.ok(keys.includes(k), k)
  assert.ok(!keys.includes('companion'))
  const reading = interpretLcg(entries, { now: Date.parse(at(5.5)) })
  assert.equal(reading.find((r) => r.key === 'alerts').level, 'alert')
  // Second stage: 2 h limit after a previous birth.
  const second = [{ actualAt: at(0), reading: { cervix: 10 } }]
  assert.equal(lcgAlerts(second, { para: 1, now: Date.parse(at(2.1)) })[0].key, 'second')
  assert.equal(lcgAlerts(second, { para: 0, now: Date.parse(at(2.1)) }).length, 0)
})
