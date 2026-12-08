import test from 'node:test'
import assert from 'node:assert/strict'
import { bedTakenBy, freeSpaces, wardFromInstructions } from '../src/lib/wards.js'

const ward = { name: 'Medical Ward', spaces: ['Bed 01', 'Bed 02', 'Bed 03'] }
const visits = [
  { id: 'a', type: 'inpatient', status: 'with_doctor', admission: { ward: 'Medical Ward', bed: 'Bed 02' } },
  { id: 'b', type: 'inpatient', status: 'closed', admission: { ward: 'Medical Ward', bed: 'Bed 01' } },
  { id: 'c', type: 'inpatient', status: 'waiting', admission: { ward: 'Medical Ward', bed: 'Bed 03', dischargedAt: '2026-12-01' } },
  { id: 'd', type: 'inpatient', status: 'waiting', admission: { ward: 'Surgical Ward', bed: 'Bed 01' } },
]

test('occupied beds are not offered; closed, discharged and other wards free them', () => {
  assert.deepEqual(freeSpaces(ward, visits), ['Bed 01', 'Bed 03'])
})

test('a bed held by another open admission is reported, case-insensitively', () => {
  assert.equal(bedTakenBy(visits, 'medical ward', ' bed 02 ')?.id, 'a')
  assert.equal(bedTakenBy(visits, 'Medical Ward', 'Bed 02', 'a'), null)
  assert.equal(bedTakenBy(visits, 'Medical Ward', ''), null)
})

test('reads the ward from the doctor admission instructions', () => {
  assert.equal(wardFromInstructions([ward], 'medical ward, strict I/O'), 'Medical Ward')
  assert.equal(wardFromInstructions([ward], 'ICU'), '')
})
