import { test } from 'node:test'
import assert from 'node:assert/strict'
import { findWork } from '../src/lib/worklist.js'
const rows = [
  {
    id: '1',
    patientName: 'Ada Test',
    admission: { ward: 'South', bed: 'B03' },
    visitNo: 'V001',
  },
  {
    id: '2',
    name: 'Ada Sample',
    identifier: 'PT02',
    procedure: 'Example',
    prescriber: 'Dr Test',
  },
]
test('finder matches ward, bed, visit, identifier, prescriber and procedure without changing order', () => {
  for (const q of ['B03 south', 'V001', 'test ada V001'])
    assert.deepEqual(findWork(rows, q), [rows[0]])
  for (const q of ['Example', 'dr Test', 'pt02'])
    assert.deepEqual(findWork(rows, q), [rows[1]])
  assert.deepEqual(
    rows.map((r) => r.id),
    ['1', '2'],
  )
})
test('finder does not search private notes or unrelated data', () => {
  assert.deepEqual(findWork([{ ...rows[0], note: 'Hidden' }], 'Hidden'), [])
  assert.deepEqual(findWork(rows, 'a'), [])
})
