import test from 'node:test'
import assert from 'node:assert/strict'
import { approved } from './identity.js'
test('only scheduled main reset in the owner repository',()=>{
 const claims={repository_id:'1419501138',ref:'refs/heads/main',event_name:'schedule',workflow_ref:'Dibia-code/dibia-HMS/.github/workflows/staging-reset.yml@refs/heads/main'}
 assert.ok(approved(claims))
 for(const key of Object.keys(claims))assert.ok(!approved({...claims,[key]:'other'}))
})
