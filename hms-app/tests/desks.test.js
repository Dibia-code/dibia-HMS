import { test } from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../../backend/src/departments/catalog.js'
import { desks, queues, workSteps } from '../src/features/departments/desks.js'
test('every department has a distinct desk and a valid first action', () => {
  assert.deepEqual(Object.keys(desks), Object.keys(catalog))
  for (const [id, mod] of Object.entries(catalog)) {
    assert.ok(workSteps(mod).length)
    assert.ok(queues(id, []).length >= 3)
  }
})
test('critical and pending queues keep unrelated states out', () => {
  const rows = ['critical', 'reserved', 'available'].map((status) => ({
    status,
  }))
  assert.deepEqual(
    queues(27, rows).map((q) => q.rows.length),
    [3, 0, 1, 1],
  )
  assert.deepEqual(
    workSteps(catalog[30], { status: 'acquired' }).map((s) => s.title),
    ['Sign report'],
  )
})
