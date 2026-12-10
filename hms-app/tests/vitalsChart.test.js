import assert from 'node:assert/strict'
import test from 'node:test'
import { parseVitals, partographLines, vitalsSeries } from '../src/lib/vitalsChart.js'

test('free-text observations written the way nurses write them are charted', () => {
  assert.deepEqual(parseVitals('T-36.8°C, P-106b/m R-20c/m BP-190/130 mmHg, SpO2-100%'),
    { temperature: 36.8, pulse: 106, respiratoryRate: 20, systolic: 190, diastolic: 130, oxygen: 100 })
  assert.deepEqual(parseVitals('Pulse 76 bpm'), { pulse: 76 })
})

test('structured vitals win over parsed text and rows are oldest first', () => {
  const rows = vitalsSeries([
    { kind: 'observation', actualAt: '2026-12-10T10:00:00Z', values: 'P 90', vitals: { pulse: 92 } },
    { kind: 'observation', actualAt: '2026-12-10T06:00:00Z', values: 'T 37.2' },
    { kind: 'nursing-note', actualAt: '2026-12-10T07:00:00Z', note: 'P 300' },
  ])
  assert.deepEqual(rows.map((r) => [r.temperature, r.pulse]), [[37.2, undefined], [undefined, 92]])
})

test('partograph flags crossing the alert and action lines', () => {
  const at = (h) => new Date(Date.UTC(2026, 11, 10, 6 + h)).toISOString()
  const ok = partographLines([{ actualAt: at(0), reading: { cervix: 4 } }, { actualAt: at(2), reading: { cervix: 6 } }])
  assert.equal(ok.crossedAlert, false)
  const slow = partographLines([{ actualAt: at(0), reading: { cervix: 4 } }, { actualAt: at(3), reading: { cervix: 5 } }, { actualAt: at(6), reading: { cervix: 5 } }])
  assert.equal(slow.crossedAlert, true)
  assert.equal(slow.crossedAction, true)
})
