import assert from 'node:assert/strict'
import test from 'node:test'
import { auditKind, belongsToPatient, patientAuditEntries } from '../src/lib/audit.js'

const chinedu = { id: 'pt_1', fullName: 'Chinedu Okeke' }

test('record views count as views, everything else as changes', () => {
  assert.equal(auditKind({ action: 'record.viewed', kind: 'view' }), 'view')
  assert.equal(auditKind({ action: 'patient.updated' }), 'change')
})

test('entries are matched to a patient by id, or by name for older entries', () => {
  assert.equal(belongsToPatient({ patientId: 'pt_1' }, chinedu), true)
  assert.equal(belongsToPatient({ patientId: 'pt_2', ref: 'Chinedu Okeke · bill' }, chinedu), false)
  assert.equal(belongsToPatient({ ref: 'Chinedu Okeke · V-DEMO-0001' }, chinedu), true)
  assert.equal(belongsToPatient({ ref: 'Chinedu Okekeson · V-1' }, chinedu), false)
})

test('access history filters by type and lists newest first', () => {
  const entries = [
    { id: 'a', action: 'record.viewed', kind: 'view', patientId: 'pt_1', at: '2026-12-10T09:00:00Z' },
    { id: 'b', action: 'patient.updated', ref: 'Chinedu Okeke', at: '2026-12-10T10:00:00Z' },
    { id: 'c', action: 'record.viewed', kind: 'view', patientId: 'pt_9', at: '2026-12-10T11:00:00Z' },
  ]
  assert.deepEqual(patientAuditEntries(entries, chinedu).map((e) => e.id), ['b', 'a'])
  assert.deepEqual(patientAuditEntries(entries, chinedu, 'view').map((e) => e.id), ['a'])
})

test('reception DOB check compares without needing the stored date shown', async () => {
  const { dobMatches } = await import('../src/lib/patients.js')
  assert.equal(dobMatches('1972-01-22', '1972-01-22'), true)
  assert.equal(dobMatches('1972-01-22', '1972-02-22'), false)
  assert.equal(dobMatches('', '1972-01-22'), false)
})
