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

import { gcsTotal, news2, nextObsDue } from '../src/lib/vitalsChart.js'

test('GCS totals only a complete E V M set and lowers NEWS2 consciousness', () => {
  assert.equal(gcsTotal({ gcsEye: 3, gcsVerbal: 4, gcsMotor: 6 }), 13)
  assert.equal(gcsTotal({ gcsEye: 3, gcsMotor: 6 }), null)
  assert.equal(news2({ respiratoryRate: 16, oxygen: 98, systolic: 120, pulse: 78, temperature: 36.8, gcsEye: 3, gcsVerbal: 4, gcsMotor: 6 }).parts.consciousness, 3)
})

test('NEWS2 scores the RCP bands and needs a full set', () => {
  assert.equal(news2({ respiratoryRate: 16, oxygen: 98, systolic: 120, pulse: 78, temperature: 36.8 }).score, 0)
  const sick = news2({ respiratoryRate: 26, oxygen: 92, systolic: 98, pulse: 118, temperature: 38.6, onOxygen: true })
  assert.equal(sick.score, 3 + 2 + 2 + 2 + 2 + 1)
  assert.equal(sick.risk, 'high')
  assert.equal(news2({ respiratoryRate: 16, oxygen: 98, systolic: 120, pulse: 78, temperature: 36.8, consciousness: 'V' }).risk, 'low-medium')
  assert.equal(news2({ respiratoryRate: 16, oxygen: 98, pulse: 78, temperature: 36.8 }), null)
  const due = nextObsDue([{ at: '2026-12-12T10:00:00Z', respiratoryRate: 22, oxygen: 95, systolic: 120, pulse: 95, temperature: 37 }])
  assert.equal(due.hours, 4)
})

import { interpretPartograph, interpretVitals } from '../src/lib/vitalsChart.js'

test('chart reading in plain words', () => {
  const rows = [
    { at: '2026-12-10T08:00:00Z', temperature: 37.9, pulse: 104, respiratoryRate: 22, systolic: 178, diastolic: 104, oxygen: 96 },
    { at: '2026-12-11T08:00:00Z', temperature: 37.0, pulse: 86, respiratoryRate: 18, systolic: 150, diastolic: 92, oxygen: 98 },
    { at: '2026-12-12T08:00:00Z', temperature: 36.8, pulse: 78, respiratoryRate: 16, systolic: 142, diastolic: 88, oxygen: 99 },
  ]
  const items = Object.fromEntries(interpretVitals(rows).map((i) => [i.key, i]))
  assert.match(items.pulse.text, /^within normal, coming down from 104 to 78\/min over 2 days; last abnormal reading 104/)
  assert.match(items.systolic.text, /from 178\/104 to 142\/88 mmHg/)
  assert.equal(items.news.level, 'ok')
  const pg = interpretPartograph([
    { actualAt: '2026-12-12T08:00:00Z', reading: { cervix: 4, fhr: 140, contractions: 2, contractionSeconds: 30 } },
    { actualAt: '2026-12-12T12:00:00Z', reading: { cervix: 6, fhr: 100, contractions: 4, contractionSeconds: 45 } },
  ], { start: '2026-12-12T08:00:00Z', crossedAlert: true })
  const p = Object.fromEntries(pg.map((i) => [i.key, i]))
  assert.match(p.cervix.text, /4 → 6 cm in 4 h \(0\.5 cm\/h/)
  assert.equal(p.fhr.level, 'alert')
  assert.match(p.contractions.text, /strong/)
})

test('BP interpretation uses the higher ISH category and flags pregnancy emergencies',()=>{
 for(const [systolic,diastolic,expected] of [[142,88,'Grade 1'],[156,96,'Grade 1'],[160,98,'Grade 2'],[129,84,'Normal'],[129,85,'High-normal'],[130,80,'High-normal'],[125,90,'Grade 1'],[125,100,'Grade 2']]){
   const bp=interpretVitals([{systolic,diastolic}]).find(i=>i.key==='systolic')
   assert.ok(bp.text.startsWith(expected),bp.text)
 }
 for(const [systolic,diastolic] of [[160,90],[150,110]]) {
   const bp=interpretVitals([{systolic,diastolic,pregnant:true}]).find(i=>i.key==='systolic')
   assert.equal(bp.level,'alert')
   assert.match(bp.text,/Urgent/)
 }
})
