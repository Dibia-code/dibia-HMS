import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { cardSvg, readSample, sampleCard } from '../src/features/stations/card.js'
import { parseLink } from '../src/features/stations/links.js'

test('both card styles have the same QR fallback and a distinct tap instruction', () => {
  const printed = cardSvg(false, '')
  const tap = cardSvg(true, '')
  const qr = svg => svg.split('shape-rendering="crispEdges">')[1]
  assert.ok(qr(printed)?.includes('<path'))
  assert.equal(qr(printed), qr(tap))
  assert.match(tap, /Tap the reader/)
  assert.doesNotMatch(printed, /Tap the reader/)
  assert.equal(parseLink(sampleCard, new URL(sampleCard).origin), null)
})

test('the training NFC reader recognises only the fictional card as a single URL record', () => {
  const record = {recordType:'url',data:new DataView(new TextEncoder().encode(sampleCard).buffer)}
  assert.equal(readSample([record]),true)
  for(const records of [[],[record,record],[{...record,recordType:'text'}],
    [{...record,data:new TextEncoder().encode(sampleCard+'0')}],[{recordType:'url'}]]){
    assert.equal(readSample(records),false)
  }
})

test('combined pilot keeps both My Care and staff integration points during redesign',async()=>{
  // This is a wiring check. Update the boundaries if these components move.
  const source = file => readFile(new URL('../src/'+file,import.meta.url),'utf8')
  const care = await source('features/care/MyCare.jsx')
  for(const symbol of [/<PatientStation\b/, /<FollowUp\b/, /downloadCopy\(/]){
    assert.match(care,symbol,'Review docs/preview-handoff.md before replacing patient integrations')
  }
  assert.match(await source('components/shell/Topbar.jsx'),/<StaffStation\b/)
  assert.match(await source('features/stations/Stations.jsx'),/<CardReader\b/)
})
