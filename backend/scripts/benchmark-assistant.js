// Synthetic fixtures only. No application login, database or API credentials.
import { assistant } from '../src/assistant.js'
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
const cases=[
  ['cashier','transfer','en','verify'], ['cashier','transfer','pcm','verify'],
  ['receptionist','queue','pcm','queue'], ['nurse','sync','pcm','sync'],
  ['nurse','indicator','en','sync'], ['doctor','queue','en','queue']
]
const modes=process.argv.includes('--models')?['qwen','gemma']:['guide','missing','fixture']
for(const mode of modes){
  const counts=[]
  const provider=mode==='fixture'?async(id,payload)=>{
    const content=payload.messages[1].content
    const choices=JSON.parse(typeof content==='string'?content:content[0].text).choices
    return {action:Object.keys(choices)[0]}
  }:undefined
  const api=assistant({DIBIA_ASSISTANT:mode==='guide'?'guide':'local',
    DIBIA_MODELS:['qwen','gemma'].includes(mode)?mode:'qwen,gemma'},provider)
  let matches=0
  const rounds=modes.includes('guide')?100:1
  for(let i=0;i<rounds;i++)for(const [role,topic,language,expected] of cases){
    const before=performance.now()
    const result=await api.ask({tenantId:'synthetic',sub:'run-'+i+'-'+role,roles:[role]}, {topic,language})
    counts.push(performance.now()-before)
    assert.equal(result.status,200)
    if(result.action===expected)matches++
  }
  counts.sort((a,b)=>a-b)
  console.log(JSON.stringify({mode,requests:counts.length,guideMatchesIncludingFallback:matches,
    p95ms:Number(counts[Math.floor(.95*counts.length)].toFixed(3)),peakProcessMiB:Math.ceil(process.resourceUsage().maxRSS/1024),
    ...api.stats()}))
}
