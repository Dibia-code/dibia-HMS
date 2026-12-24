import test from 'node:test'
import assert from 'node:assert/strict'
import { queues } from '../src/features/departments/desks.js'
test('active holds remain visible across storage and post-mortem until cleared',()=>{
  const cases=['stored','post-mortem','stored'].map((status,i)=>({status,data:{holdActive:i!==2}}))
  assert.deepEqual(queues(28,cases).find(q=>q.title==='On hold').rows,cases.slice(0,2))
})
