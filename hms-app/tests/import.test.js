import test from 'node:test'
import assert from 'node:assert/strict'
import {previewImport,linkRecord,unlinkRecord} from '../src/lib/legacy.js'
const line='old1\tAda\tSample\t1990-01-10\t08000000000\tfemale'
const existing={id:'p',fullName:'Ada Sample',dob:'1990-01-10',phone:'08000000000',allergies:['Fixture']}
test('trial reports malformed rows, duplicate source ids and human review candidates',()=>{
 const result=previewImport([line,line,line.replace('old1','old2').replace('01-10','02-31'),'bad'].join('\n'),[existing])
 assert.deepEqual(result[0].matches.map(p=>p.id),['p'])
 assert.equal(result.filter(r=>r.error).length,3)
 assert.ok(!existing.legacy)
 assert.equal(previewImport(line.replace('Ada','Other').replace('Sample','Visitor'),[existing])[0].matches.length,1)
})
test('link preserves clinical fields and undo removes only that association',()=>{
 const data=previewImport(line,[])[0].entry
 const merged=linkRecord(existing,data)
 assert.throws(()=>linkRecord(merged,data))
 assert.deepEqual(unlinkRecord(merged,data.sourceId),{...existing,legacy:[]})
 assert.equal(previewImport(line,[merged])[0].error,'Already imported')
})
