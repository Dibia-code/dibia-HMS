import test from 'node:test'
import assert from 'node:assert/strict'
import { searchIcd, differentialsFor, icdLabel, codesInText } from '../src/lib/icd10.js'
import { suggestCompletion, sentencesToLearn } from '../src/lib/phraseAssist.js'
import { normaliseSpeech, parseUtterance, appendDictation, OP_NOTE_SCRIBE_FIELDS } from '../src/lib/scribe.js'

test('ICD-10 search finds by name, everyday word and code', () => {
  assert.equal(searchIcd('malaria')[0].code, 'B54')
  assert.ok(searchIcd('fibroid').some((d) => d.code === 'D25.9'))
  assert.equal(searchIcd('K35')[0].code, 'K35.8')
  assert.deepEqual(searchIcd('x'), [])
})

test('differentials follow the presenting complaint', () => {
  const codes = differentialsFor('Fever of 3 days duration with headache').map((d) => d.code)
  assert.equal(codes[0], 'B54')
  assert.ok(codes.includes('A01.0'))
  assert.deepEqual(differentialsFor(''), [])
  assert.ok(!differentialsFor('pain for one year').some((d) => d.code === 'H66.9'))
})

test('chosen codes can be read back from the note', () => {
  const text = `${icdLabel(searchIcd('malaria')[0])}\nDifferential: ${icdLabel(searchIcd('typhoid')[0])}`
  assert.deepEqual(codesInText(text), ['B54', 'A01.0'])
})

test('phrase completion works at the start and in the middle of a sentence', () => {
  assert.equal(suggestCompletion('Fever of 3', 'presentingComplaint'), ' days duration')
  assert.equal(suggestCompletion('High fever since Monday, no history of vom', 'historyOfPresentingComplaint'), 'iting')
  assert.equal(suggestCompletion('Not a known hyper', 'pastMedicalSurgicalHistory'), 'tensive, diabetic, asthmatic or sickle cell patient')
  assert.equal(suggestCompletion('ab', 'diagnosis'), null)
  assert.equal(suggestCompletion('Lives at Ab', 'familySocialHistory', ['Lives at Aba with her husband']), 'a with her husband')
  assert.deepEqual(sentencesToLearn('No known drug allergies. Ok.'), ['No known drug allergies'])
})

test('speech becomes clinical shorthand', () => {
  assert.equal(normaliseSpeech('closed with vicryl two oh and nylon 3 0 to skin'), 'Closed with Vicryl 2/0 and Nylon 3/0 to skin')
  assert.equal(normaliseSpeech('give ceftriaxone 1 gram intravenously twice daily full stop'), 'Give ceftriaxone 1 g IV BD.')
  assert.equal(normaliseSpeech('blood pressure 120 over 80 pulse 88 beats per minute'), 'BP 120/80 pulse 88 bpm')
  assert.equal(normaliseSpeech('iv ceftriaxone 1 gram stat'), 'IV ceftriaxone 1 g STAT')
  assert.equal(normaliseSpeech('nil by mouth new line paracetamol 1 g at night'), 'NBM\nParacetamol 1 g nocte')
})

test('a section name at the start of a phrase moves the scribe', () => {
  const a = parseUtterance('findings inflamed retrocaecal appendix', OP_NOTE_SCRIBE_FIELDS, 'procedure')
  assert.deepEqual(a, [{ type: 'section', key: 'findings' }, { type: 'text', key: 'findings', text: 'Inflamed retrocaecal appendix' }])
  assert.deepEqual(parseUtterance('Post op orders', OP_NOTE_SCRIBE_FIELDS, 'findings'), [{ type: 'section', key: 'postOp' }])
  assert.deepEqual(parseUtterance('scratch that', OP_NOTE_SCRIBE_FIELDS, 'findings'), [{ type: 'command', command: 'undo' }])
  assert.deepEqual(parseUtterance('sutures scratch that', OP_NOTE_SCRIBE_FIELDS, 'findings').at(-1), { type: 'command', command: 'undo' })
  assert.equal(parseUtterance('no pus seen', OP_NOTE_SCRIBE_FIELDS, 'findings')[0].key, 'findings')
})

test('dictation is appended as sentences', () => {
  assert.equal(appendDictation('', 'inflamed appendix'), 'Inflamed appendix.')
  assert.equal(appendDictation('Inflamed appendix', 'no pus'), 'Inflamed appendix. No pus.')
  assert.equal(appendDictation('Inflamed appendix.\n', 'no pus'), 'Inflamed appendix.\nNo pus.')
})
