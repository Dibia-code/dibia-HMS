import test from 'node:test'
import assert from 'node:assert/strict'
import { assistant, localModels } from '../src/assistant.js'

const auth={sub:'staff-a',tenantId:'training',roles:['cashier']}
const env={DIBIA_ASSISTANT:'local',DIBIA_MODELS:'qwen,gemma'}
const help={topic:'transfer',language:'en'}
const good=async()=>({action:'verify'})
test('single inference, contextual followup, isolation and safe cache',async()=>{
 const calls=[]
 const api=assistant(env,async (id,prompt)=>{calls.push([id,prompt]);return good()})
 const first=await api.ask(auth,help)
 assert.equal(first.action,'verify')
 assert.equal(calls.length,1)
 assert.equal(calls[0][0],'qwen')
 assert.equal(JSON.stringify(calls).includes(auth.sub),false)
 await api.ask(auth,help)
 assert.equal(calls.length,1)
 await api.ask({...auth,tenantId:'other'},help)
 assert.equal(calls.length,2)
 assert.equal((await api.ask({...auth,sub:'other'},{follow:true})).status,400)
 assert.equal((await api.ask(auth,{follow:true})).action,'verify')
 assert.equal(api.stats().hits,1)
 assert.ok(!JSON.stringify(api.stats()).includes(auth.tenantId))
})
test('no private data, clinical requests or permissions bypass',async()=>{
 let calls=0
 const api=assistant(env,async()=>{calls++;return good()})
 for(const input of [{...help,text:'Synthetic chart'}, {...help,image:'sample'}, {topic:'diagnose'}, {topic:'prescribe'}, {topic:'constructor'}, {topic:'sync',language:'xx'},null]){
  assert.equal((await api.ask(auth,input)).status,400)
 }
 for(const actor of [{...auth,roles:['nurse']},{...auth,permDenies:['billing.view']},{...auth,tenantId:''}]){
  assert.equal((await api.ask(actor,help)).status,403)
 }
 assert.equal(calls,0)
})
test('fallback on busy, malformed or late provider, no arbitrary text',async()=>{
 for(const fail of [async()=>{throw Error('429')},async()=>({action:'verify',name:'sample'}),async()=>new Promise(()=>{})]){
  const api=assistant({...env,DIBIA_AI_TIMEOUT_MS:'100'},(id)=>id==='qwen'?fail():good())
  assert.equal((await api.ask(auth,help)).action,'verify')
  assert.equal(api.stats().attempts,2)
 }
})
test('image only to vision, no fallback to text model',async()=>{
 const api=assistant(env,async(id,prompt)=>{
  assert.equal(id,'gemma')
  assert.match(prompt.messages[1].content[1].image_url.url,/^data:image\/png;base64,/)
  return {action:'wrong'}
 })
 assert.equal((await api.ask(auth,{topic:'indicator'})).action,'sync')
 assert.equal(api.stats().attempts,1)
 assert.equal(api.stats().fallbacks,1)
})
test('off, paid providers, hosted servers, limits and configurable order',async()=>{
 assert.equal((await assistant({},good).ask(auth,help)).status,404)
 for(const settings of [{...env,DIBIA_MODELS:'paid'}, {...env,RENDER:'true'},{...env,DIBIA_ASSISTANT:'guide'}]){
  const api=assistant(settings,good)
  assert.equal((await api.ask(auth,help)).action,'verify')
  assert.equal(api.stats().attempts,0)
 }
 const api=assistant({...env,DIBIA_MODELS:'gemma,qwen'},async id=>{assert.equal(id,'gemma');return good()})
 for(let i=0;i<10;i++)await api.ask(auth,help)
 assert.equal((await api.ask(auth,help)).status,429)
 assert.equal(api.stats().attempts,1)
 assert.ok(Object.values(localModels).every(m=>m.socket.startsWith('/run/dibia/')))
})

import {registerAssistant} from '../src/assistant.js'
import express from 'express'
import {once} from 'node:events'
test('HTTP boundary enforces authenticated workflow scope and rejects uploads',async t=>{
 const app=express()
 app.use(express.json())
 const stub=(req,res,next)=>{
   if(req.get('X-Training')!=='cashier')return res.sendStatus(401)
   req.auth=auth
   next()
 }
 registerAssistant(app,stub,fn=>fn,{DIBIA_ASSISTANT:'guide'})
 const server=app.listen(0,'127.0.0.1')
 t.after(()=>server.close())
 await once(server,'listening')
 const post=(body,role='cashier')=>fetch('http://127.0.0.1:'+server.address().port+'/assistant/help',{
   method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json','X-Training':role}
 })
 assert.equal((await post(help,'anonymous')).status,401)
 assert.equal((await post({topic:'queue'})).status,403)
 assert.equal((await post({...help,image:'a'})).status,400)
 const response=await post(help)
 assert.deepEqual(Object.keys(await response.json()),['message'])
})
