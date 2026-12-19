import { request } from 'node:http'
import { crc32, deflateSync } from 'node:zlib'
import { hasPermission } from './policy.js'

export const localModels = Object.freeze({
  qwen: Object.freeze({socket:'/run/dibia/qwen.sock', model:'Qwen3-4B-Instruct-2507', vision:false}),
  gemma: Object.freeze({socket:'/run/dibia/gemma.sock', model:'gemma-4-E4B-it', vision:true})
})
// Only curated, non-clinical training material enters the prompt.
const topics = {
  transfer:{permission:'billing.view',complex:true,actions:['verify','receipt'],en:'A transfer is still pending and someone asks for a receipt.',pcm:'Transfer never show and dem dey ask for receipt.'},
  queue:{permission:'queue.view',actions:['queue','search'],en:'Find a visit already in the queue.',pcm:'Find person wey don join queue.'},
  sync:{permission:'dashboard.view',actions:['sync','device'],en:'Changes are waiting to send while offline.',pcm:'Network no dey. Changes never send.'},
  indicator:{permission:'dashboard.view',vision:true,actions:['sync','device'],en:'Amber means waiting to sync. Blue means device help. Which help card matches this training indicator?',pcm:'Amber mean say changes never send. Blue na device help. Which one match this sign?'}
}
const cards = {
  verify:['Check the transfer in the authorised payments view. Keep it pending until verified.','Check the transfer for the approved payment screen. Leave am pending till confirmation.'],
  receipt:['Issue a receipt only after confirmation. Check the bill before printing.','Confirm the money first. Check the bill before you print receipt.'],
  queue:['Open Queue and check the branch and visit status filters.','Open Queue. Check the branch and visit status.'],
  search:['Search for the existing visit before opening another one.','Find the old visit first before you open another one.'],
  sync:['Keep this device signed in. Reconnect and check the sync indicator before repeating any entry.','Stay signed in. When network come back, check sync before you enter anything again.'],
  device:['Keep unsent work on the device. Ask the facility administrator for device support.','Keep work wey never send for this device. Ask your admin for help.']
}

// A generated solid amber square. No uploaded file or URL is accepted.
function indicator() {
  function chunk(type,data) {
    const bytes=Buffer.concat([Buffer.from(type),data])
    const result=Buffer.alloc(bytes.length+8)
    result.writeUInt32BE(data.length)
    bytes.copy(result,4)
    result.writeUInt32BE(crc32(bytes),bytes.length+4)
    return result
  }
  const header=Buffer.from([0,0,0,64,0,0,0,64,8,2,0,0,0])
  const row=Buffer.alloc(193)
  row.fill(Buffer.from([255,180,0]),1)
  return 'data:image/png;base64,'+Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),
    chunk('IHDR',header),chunk('IDAT',deflateSync(Buffer.concat(Array(64).fill(row)))),chunk('IEND',Buffer.alloc(0))]).toString('base64')
}
function prompt(id,task,language,follow) {
  const text=JSON.stringify({scenario:task[language],previous:follow||null,
    choices:Object.fromEntries(task.actions.map(action=>[action,cards[action][language==='pcm'?1:0]]))})
  const content=task.vision ? [{type:'text',text},{type:'image_url',image_url:{url:indicator()}}] : text
  return {model:localModels[id].model,temperature:0,max_tokens:32,
    messages:[{role:'system',content:'You are Dibia, a concise staff workflow guide. Pick the most relevant safe help card. For a follow-up prefer the next useful card. No clinical advice. Return only JSON with action.'},{role:'user',content}],
    response_format:{type:'json_schema',json_schema:{name:'help',strict:true,schema:{type:'object',properties:{action:{type:'string',enum:task.actions}},required:['action'],additionalProperties:false}}}}
}

export function runLocal(id,payload,signal) {
  return new Promise((resolve,reject)=>{
    const fail=()=>reject(Error('Local model unavailable'))
    const req=request({socketPath:localModels[id].socket,path:'/v1/chat/completions',method:'POST',
      agent:false,signal,headers:{'content-type':'application/json'}},res=>{
      res.on('error',fail)
      if(res.statusCode!==200) {res.destroy();fail();return}
      let data=''
      res.setEncoding('utf8')
      res.on('data',part=>{
        data+=part
        if(data.length>8192){res.destroy();fail()}
      })
      res.on('end',()=>{
        try {resolve(JSON.parse(JSON.parse(data).choices[0].message.content))}
        catch {fail()}
      })
    })
    req.on('error',fail)
    req.end(JSON.stringify(payload))
  })
}

export function assistant(env,invoke=runLocal) {
  const mode=env.DIBIA_ASSISTANT
  const enabled=['guide','local'].includes(mode)
  const allowed=mode==='local' && !env.RENDER && !env.RENDER_SERVICE_NAME
  const order=allowed ? [...new Set((env.DIBIA_MODELS??'qwen,gemma').split(','))].filter(id=>Object.hasOwn(localModels,id)) : []
  const timeout=Math.max(100,Math.min(5000,Number(env.DIBIA_AI_TIMEOUT_MS)||1800))
  const sessions=new Map()
  const metrics={requests:0,attempts:0,hits:0,failures:0,fallbacks:0,limited:0,qwen:0,gemma:0}
  let busy=false
  function permitted(auth,task) {
    return hasPermission({permission:task.permission,roles:auth.roles,grants:auth.permGrants,denies:auth.permDenies})
  }
  async function ask(auth,input) {
    if(!enabled)return {status:404}
    if(!auth?.sub || !auth.tenantId || !Array.isArray(auth.roles))return {status:403}
    const now=Date.now()
    const scope=JSON.stringify([auth.tenantId,auth.branchId,auth.sub])
    const prior=sessions.get(scope)
    const session=prior?.expires>now?prior:{expires:now+300000,start:now,count:0}
    const follow=input?.follow===true
    if(!input || typeof input!=='object' || Array.isArray(input) ||
       Object.keys(input).some(k=>!(follow?['follow']:['topic','language']).includes(k)))return {status:400}
    const topic=follow?session.topic:input.topic
    const language=follow?session.language:input.language??'en'
    if(typeof topic!=='string'||!Object.hasOwn(topics,topic)||!['en','pcm'].includes(language))return {status:400}
    const task=topics[topic]
    if(!permitted(auth,task))return {status:403}
    if(now-session.start>=60000){session.start=now;session.count=0}
    if(++session.count>10){metrics.limited++;return {status:429}}
    if(!sessions.has(scope)&&sessions.size>=500){
      for(const [key,value] of sessions)if(value.expires<=now)sessions.delete(key)
      if(sessions.size>=500)return {status:429}
    }
    sessions.set(scope,session)
    metrics.requests++
    const previous=follow?session.action:null
    const cached=!follow && session.topic===topic && session.language===language && session.cachedUntil>now
    let action=cached?session.action:null
    if(cached)metrics.hits++
    // Simple lookups need no model. Reuse the same safe context on a retry.
    const needsModel=task.complex||task.vision||language==='pcm'||follow
    if(!action && needsModel && !busy) {
      busy=true
      try {
        for(const id of order.filter(id=>!task.vision||localModels[id].vision).slice(0,2)){
          const controller=new AbortController()
          let timer
          try {
            metrics.attempts++
            metrics[id]++
            const limit=new Promise((_,reject)=>{
              timer=setTimeout(()=>{controller.abort();reject(Error('timeout'))},timeout)
            })
            const answer=await Promise.race([invoke(id,prompt(id,task,language,previous),controller.signal),limit])
            if(!answer||Object.keys(answer).length!==1||!task.actions.includes(answer.action))throw Error('schema')
            action=answer.action
            break
          } catch {metrics.failures++}
          finally {clearTimeout(timer)}
        }
      } finally {busy=false}
    }
    if(!action){
      if(needsModel)metrics.fallbacks++
      action=task.actions.find(a=>a!==previous)??task.actions[0]
    }
    Object.assign(session,{topic,language,action,cachedUntil:cached?session.cachedUntil:now+30000})
    return {status:200,action,message:cards[action][language==='pcm'?1:0]}
  }
  return {ask,stats:()=>({...metrics})}
}

export function registerAssistant(app,auth,asyncRoute,env=process.env) {
  if(!['local','guide'].includes(env.DIBIA_ASSISTANT))return
  const api=assistant(env)
  app.post('/assistant/help',auth,asyncRoute(async(req,res)=>{
    const result=await api.ask(req.auth,req.body)
    if(result.status!==200)return res.status(result.status).json({message:'Workflow help unavailable'})
    res.json({message:result.message})
  }))
  // Instance-wide counters remain in process. Only facility-scoped data may
  // be returned to staff, so no global metrics endpoint is exposed.
  return api.stats
}
