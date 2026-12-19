import test from 'node:test'
import assert from 'node:assert/strict'
import { approved } from './identity.js'
test('only scheduled main reset in the owner repository',()=>{
 const claims={repository_id:'1419501138',ref:'refs/heads/main',event_name:'schedule',workflow_ref:'Dibia-code/dibia-HMS/.github/workflows/staging-reset.yml@refs/heads/main'}
 assert.ok(approved(claims))
 for(const key of Object.keys(claims))assert.ok(!approved({...claims,[key]:'other'}))
})

import { generateKeyPairSync } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { scheduled } from './identity.js'
test('accept only a fresh token from the trusted GitHub signing key',async t=>{
 const pair=generateKeyPairSync('rsa',{modulusLength:2048})
 const jwk=pair.publicKey.export({format:'jwk'})
 t.mock.method(globalThis,'fetch',async url=>{
  assert.equal(url,'https://token.actions.githubusercontent.com/.well-known/jwks')
  return {json:async()=>({keys:[{...jwk,kid:'fixture'}]})}
 })
 const claims={repository_id:'1419501138',ref:'refs/heads/main',event_name:'schedule',workflow_ref:'Dibia-code/dibia-HMS/.github/workflows/staging-reset.yml@refs/heads/main'}
 const token=audience=>jwt.sign(claims,pair.privateKey,{algorithm:'RS256',keyid:'fixture',issuer:'https://token.actions.githubusercontent.com',audience})
 assert.equal(await scheduled(token('dibia-staging-reset')),true)
 await assert.rejects(scheduled(token('another-service')))
})
