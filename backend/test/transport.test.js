import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
test('offline transfer script validates the database CA',()=>{
 const source=readFileSync(new URL('../scripts/migrate/transfer.js',import.meta.url),'utf8')
 assert.equal(source.includes('rejectUnauthorized: false'),false)
 assert.ok(source.includes('supabase-ca.crt'))
})
