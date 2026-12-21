import test from 'node:test'
import assert from 'node:assert/strict'
import {change,initial} from '../src/features/demo/rounds.js'
const active=change(initial(),{actor:'admin',op:'enable'},1)
const assign={actor:'chief',task:'notes',op:'assign',person:'registrar',hours:1,reason:'Shift cover'}
const grant=change(active,assign,2)
const submit={task:'notes',op:'submit',actor:'registrar'}
test('facility approval, scope, expiry and revocation cannot be bypassed',()=>{
 assert.throws(()=>change(initial(),assign,2))
 for(const patch of [{actor:'house'},{person:'chief'},{task:'prescribe'},{person:'nurse'},{hours:0},{hours:24},{reason:''}]){
  assert.throws(()=>change(active,{...assign,...patch},2))
 }
 assert.throws(()=>change(grant,assign,3))
 assert.throws(()=>change(grant,submit,3600002))
 assert.throws(()=>change(grant,{...submit,actor:'house'},3))
 const revoked=change(grant,{...assign,op:'revoke'},3)
 assert.throws(()=>change(revoked,submit,4))
 const paused=change(grant,{actor:'admin',op:'disable'},3)
 assert.throws(()=>change(change(paused,{actor:'admin',op:'enable'},4),submit,5))
})
test('qualified reviewers remain independent and the real author stays visible',()=>{
 const ready=change(grant,submit,3)
 const sign={...submit,op:'sign'}
 assert.throws(()=>change(ready,sign,4))
 const done=change(ready,{...sign,actor:'chief'},4)
 assert.equal(done.grants.notes.author,'registrar')
 assert.deepEqual(done.log.map(e=>e.actor),['chief','registrar','chief','admin'])
 assert.throws(()=>change(done,{...sign,actor:'chief'},5))
})
test('routine list finishes without chief and student notes stay drafts',()=>{
 const list=change(active,{...assign,person:'nurse',task:'list'},2)
 assert.equal(change(list,{...submit,task:'list',actor:'nurse'},3).grants.list.status,'done')
 const draft=change(active,{...assign,person:'student'},2)
 const ready=change(draft,{...submit,actor:'student'},3)
 assert.equal(ready.grants.notes.status,'review')
 assert.equal(change(ready,{...submit,op:'sign'},4).grants.notes.signer,'registrar')
})
