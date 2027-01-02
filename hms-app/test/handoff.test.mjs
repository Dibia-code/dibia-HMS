import test from 'node:test'
import assert from 'node:assert/strict'
import {myShift,demoClock} from '../src/components/shell/attendance.js'
import {respond,createRequest} from '../src/features/doctor/teamRequests.js'
const now=Date.parse('2026-10-15T10:00:00Z')
const user={userId:'alice',roles:['receptionist']}
test('only the assigned active shift can end, once',()=>{
 const row={ref:'R1',version:1,status:'scheduled',history:[],data:{date:'2026-10-15',staffId:'alice'}}
 const [active]=demoClock([row],row,user,now)
 assert.equal(active.status,'present')
 assert.throws(()=>demoClock([active],row,user,now))
 assert.throws(()=>demoClock([active],active,{...user,userId:'bob'},now))
 assert.throws(()=>myShift([active,active],user,now))
 const [done]=demoClock([active],active,user,now+60000)
 assert.equal(done.status,'complete')
 assert.equal(done.data.minutes,1)
 assert.throws(()=>demoClock([done],active,user,now))
})
const dept={id:'dept',name:'Medical',doctorIds:['bob']}
const doctor={id:'bob',name:'B',doctor:true}
const request={reason:'Sample',urgency:'Routine',departmentId:'dept',recipient:'bob',fromDoctor:'alice'}
const entry={authorId:'alice',id:'q'}
const chart=kind=>({route:{doctorId:'alice'},clinical:{draft:{authorId:'alice'},revision:1,teamRequests:createRequest([],{...request,kind},entry)}})
const accept=(v,actor=doctor,note='')=>respond(v,'q',actor,'Accept',note,dept,now)
test('only named doctor accepts transfer, preserving prior unsigned work',()=>{
 const v=chart('Hand over')
 assert.throws(()=>accept(v,{...doctor,id:'eve'}))
 assert.throws(()=>accept({...v,route:{doctorId:'eve'}}))
 assert.equal(respond(v,'q',doctor,'Decline','Cannot take',dept,now).route.doctorId,'alice')
 const next=accept(v)
 assert.equal(next.route.doctorId,'bob')
 assert.deepEqual(next.clinical.previousDrafts,[v.clinical.draft])
 assert.throws(()=>accept(next))
})
test('consult and co-management preserve assignment',()=>{
 assert.throws(()=>accept(chart('Consult')))
 assert.equal(accept(chart('Consult'),doctor,'Advice').route.doctorId,'alice')
 const next=respond(accept(chart('Co-manage')),'q',doctor,'Update','Review',dept,now)
 assert.equal(next.route.doctorId,'alice')
 assert.equal(next.clinical.teamRequests[0].updates[0].text,'Review')
})
test('blood requests are distinct from issue',()=>{
 const input={kind:'Blood bank',component:'Plasma',units:2,reason:'Sample',urgency:'Urgent'}
 assert.throws(()=>createRequest([],{...input,units:0},entry))
 const teamRequests=createRequest([],input,entry)
 assert.throws(()=>createRequest(teamRequests,input,entry))
 const v={clinical:{teamRequests}}
 assert.throws(()=>accept(v))
 assert.equal(accept(v,{lab:true}).clinical.teamRequests[0].status,'Acknowledged')
})
