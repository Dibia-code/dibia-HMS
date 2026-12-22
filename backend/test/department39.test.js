import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  transition,
  admin,
  doctor,
  nurse,
  lab,
  manager,
} from '../src/departments/core.js'
import mod from '../src/departments/d39.js'
const now = Date.UTC(2026, 11, 22, 8)
function act(
  record,
  op,
  fields,
  role,
  id = 'actor1',
  others = [],
  time = now,
  level = 'consultant',
) {
  return transition(
    mod,
    record,
    { op, fields, version: record?.version || 0, ref: 'UNIT01' },
    { roles: [role], id, level },
    time,
    others,
  )
}
test('export requires a different approver, expires and releases only once to the requester', () => {
  let r = act(
    null,
    'Request archive',
    { purpose: 'training', recipient: 'Officer' },
    admin,
  )
  const f = { identityVerified: 'Verified', destinationEncrypted: 'Confirmed' }
  assert.throws(() => act(r, 'Approve archive', f, admin))
  r = act(r, 'Approve archive', f, admin, 'other')
  assert.throws(() => act(r, 'Download archive', {}, admin, 'other'))
  assert.throws(() =>
    act(r, 'Download archive', {}, admin, 'actor1', [], now + 900000),
  )
  const done = act(r, 'Download archive', {}, admin)
  assert.throws(() => act(done, 'Download archive', {}, admin))
})
import { snapshot } from '../src/departments/archive.js'
test('scope, redaction, checksum, missing object and foreign file refusal', async () => {
  let name = 'H1/P1/photo/X1'
  const db = {
    async query(sql, params) {
      assert.deepEqual(params, ['H1'])
      assert.ok(sql.includes('$1'))
      return {
        rows: sql.includes('storage.objects')
          ? [{ name, bucket_id: 'patient-files' }]
          : [
              {
                entry: {
                  hospital_id: 'H1',
                  pin_hash: 'example',
                  attributes: { accessToken: 'example', age: 17 },
                },
              },
            ],
      }
    },
  }
  const pkg = await snapshot(db, 'H1', async () => Buffer.from('test'))
  assert.equal(pkg.manifest.visits.count, 1)
  assert.deepEqual(pkg.tables.patients[0], {
    hospital_id: 'H1',
    attributes: { age: 17 },
  })
  assert.equal(pkg.files[0].sha256.length, 64)
  await assert.rejects(
    snapshot(db, 'H1', async () => {
      throw Error('missing')
    }),
  )
  name = 'H2/P1/photo/X1'
  await assert.rejects(snapshot(db, 'H1', async () => Buffer.from('test')))
})
