import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {delivery,notification} from '../src/alerts.js'

test('FCM and local notifications only render fixed, nonclinical copy',()=>{
 for(const kind of ['critical','admission','handover','observation','medicine','approval','payment']){
   const message=notification({kind,name:'Fixture',diagnosis:'Fixture',result:'Fixture'})
   assert.deepEqual(Object.keys(message),['title','body'])
   assert.ok(!JSON.stringify(message).includes('Fixture'))
 }
 assert.equal(notification({kind:'critical'}).body,'Critical result waiting. Open Dibia.')
 assert.throws(()=>notification({kind:'constructor'}))
})
test('delivery rechecks approval, drops invalid tokens and never marks an alert acknowledged',async()=>{
 const token=randomUUID(), event={kind:'critical',name:'Fixture',acknowledged:false}
 let status='approved',removed=0,sent=0
 const send=delivery({project:'training-fixture',accessToken:async()=>randomUUID(),
   lookup:async()=>({token,status}),forget:async()=>{removed++},
   request:async(url,options)=>{
     sent++
     assert.equal(url,'https://fcm.googleapis.com/v1/projects/training-fixture/messages:send')
     assert.deepEqual(JSON.parse(options.body),{message:{token,notification:notification(event)}})
     return {ok:false,status:404,json:async()=>({error:{details:[{errorCode:'UNREGISTERED'}]}})}
   }})
 assert.equal(await send('device',event),'removed')
 assert.equal(removed,1)
 status='revoked'
 assert.equal(await send('device',event),'removed')
 assert.equal(removed,2)
 assert.equal(sent,1)
 assert.equal(event.acknowledged,false)
})

import {staffAlert} from '../src/shared/alerts.js'
test('urgent persists with audio, action needs a decision and info stays quiet',()=>{
 assert.deepEqual(staffAlert('critical').buttons,['Acknowledge'])
 assert.equal(staffAlert('critical').sound,true)
 assert.equal(staffAlert('critical').persistent,true)
 assert.equal(staffAlert('approval').grade,'Action')
 assert.ok(staffAlert('approval').buttons.includes('Approve'))
 assert.deepEqual(staffAlert('payment').buttons,[])
 assert.equal(staffAlert('payment').sound,false)
 assert.throws(()=>staffAlert('unknown'))
})
