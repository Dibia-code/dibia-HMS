import assert from 'node:assert/strict'
import test from 'node:test'
import { bedOccupancy, labTurnaround, patientsPerDay, revenuePerDay, theatreSummary } from '../src/lib/adminGlance.js'

const now = Date.parse('2026-12-10T12:00:00Z')
const ago = (h) => new Date(now - h * 3600000).toISOString()

test('patients and revenue are counted per WAT day, HMO and refunds handled', () => {
  const p = patientsPerDay([{ createdAt: ago(1) }, { createdAt: ago(2) }, { createdAt: ago(30) }], 3, now)
  assert.deepEqual(p.map((d) => d.value), [0, 1, 2])
  const r = revenuePerDay([
    { createdAt: ago(1), methods: [{ method: 'cash', amount: 5000 }, { method: 'hmo', amount: 9000 }] },
    { createdAt: ago(1), type: 'refund', amount: 1000, methods: [{method:'cash', amount:1000}] },
  ], [{ createdAt: ago(1), total: 2000, status:'completed', payment:'pos' }], 2, now)
  assert.equal(r.at(-1).value, 6000)
})

test('bed occupancy, theatre and lab turnaround', () => {
  const visits = [{ id: 'v1', type: 'inpatient', status: 'open', admission: { ward: 'Medical', bed: 'Bed 1' } }]
  assert.equal(bedOccupancy([{ name: 'Medical', spaces: ['Bed 1', 'Bed 2'] }], visits).pct, 50)
  const t = theatreSummary([{ status: 'booked', scheduledAt: ago(-1) }, { status: 'recovery' }, { status: 'completed', updatedAt: ago(24) }, { status: 'cancelled' }], now)
  assert.deepEqual(t, { today: 1, inProgress: 1, upcoming: 1, doneThisWeek: 1 })
  const lab = labTurnaround([
    { createdAt: ago(3), status: 'released', history: [{ action: 'release', at: ago(1) }] },
    { createdAt: ago(5), status: 'ordered', history: [], service: { turnaroundMinutes: 60 } },
  ], 14, now)
  assert.deepEqual(lab, { released: 1, median: 120, open: 1, late: 1 })
})
