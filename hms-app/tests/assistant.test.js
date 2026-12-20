import test from 'node:test'
import assert from 'node:assert/strict'
import { requestGuide } from '../src/lib/assistant.js'
test('only selected workflow labels sent and no service required',async()=>{
 const data=await requestGuide({request:async(url,options)=>{
   assert.equal(url,'/api/assistant/help')
   assert.deepEqual(JSON.parse(options.body),{topic:'sync',language:'pcm'})
   return {ok:true,json:async()=>({message:'Sample reply'})}
 }},'sync','pcm')
 assert.equal(data,'Sample reply')
 assert.match(await requestGuide({request:async()=>{throw Error('sensitive message')}},'sync','en'),/unavailable/)
})
