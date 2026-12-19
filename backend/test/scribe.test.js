import assert from 'node:assert/strict'
import test from 'node:test'
import {buildScribeRequest} from '../src/ai-scribe.js'
test('no arbitrary speech or labels leave the server',()=>{
 assert.throws(()=>buildScribeRequest({transcript:'Test Person, 1 Sample Lane, 00000000000 ID TEST-1',fields:[{key:'note',label:'Test Person'}]}))
})
