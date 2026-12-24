import test from 'node:test'
import assert from 'node:assert/strict'
import { patientNames, patientMatches } from '../src/lib/intake.js'

test('intake preserves structured names without copying unrelated inputs', () => {
  assert.deepEqual(patientNames({firstName:' Ada ', otherNames:' O ', surname:' Test ', clinician:'Outside'}),
    {firstName:'Ada', otherNames:'O', surname:'Test', fullName:'Ada O Test'})
  assert.throws(() => patientNames({firstName:'Ada', surname:' '}))
})
test('surname first finds both namesakes without merging patients', () => {
  const rows = ['A1','A2'].map(dibiaId => ({fullName:'Ada O Test', dibiaId}))
  assert.equal(patientMatches(rows,'TEST ada').length, 2)
  assert.equal(patientMatches(rows,'A2')[0].dibiaId, 'A2')
})
