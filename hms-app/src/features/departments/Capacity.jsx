import {useState,useEffect} from 'react'
import {useAuth} from '@/auth/AuthContext'
import {availability,capacityRights,book} from './capacity'
import './capacity.css'

const key='dibia.demo.capacity.1'
const initial=[
 {name:'Training Medical Centre',area:'Aba, Abia',services:['Trauma','General emergency'],beds:2,deposit:0},
 {name:'Sample Specialist Hospital',area:'Umuahia, Abia',services:['Maternity','General emergency'],beds:0,deposit:5000}
]
function read(){
 const stored=localStorage.getItem(key)
 if(stored)return JSON.parse(stored)
 const list=initial.map(s=>({...s,updated:Date.now(),slots:[],alerts:[]}))
 localStorage.setItem(key,JSON.stringify(list))
 return list
}
export default function Capacity({choose,urgent=false,visitNo}) {
 const {user,can}=useAuth()
 const deposits=user.roles.some(r=>['facility_admin','ceo_owner','super_admin'].includes(r)) ||
   (user.roles.includes('general_manager') && can('operations.review') && can('training.deposit'))
 const [sites,set]=useState(read),[now,tick]=useState(Date.now),[service,filter]=useState('All')
 const [status,message]=useState('')
 useEffect(()=>{
   function refresh(){set(read());tick(Date.now())}
   const timer=setInterval(refresh,15000)
   window.addEventListener('storage',refresh)
   return ()=>{clearInterval(timer);window.removeEventListener('storage',refresh)}
 },[])
 function change(site,patch,msg){
   const rows=read(),i=rows.findIndex(s=>s.name===site.name)
   if(JSON.stringify(site)!==JSON.stringify(rows[i])){set(rows);message('New report received. Check and retry.');return}
   rows[i]={...site,...patch}
   localStorage.setItem(key,JSON.stringify(rows));set(rows);tick(Date.now());message(site.name+' · '+msg)
 }
 return <section className="capacity-box">
   <h3>Receiving hospitals · Simulation</h3>
   <p role={urgent?'alert':undefined}>Fictional capacity only. Call the receiving team before transfer. Never delay emergency care for payment or booking.</p>
   <label>Service <select value={service} onChange={e=>filter(e.target.value)}>
    {['All','Trauma','General emergency','Maternity'].map(v=><option key={v}>{v}</option>)}
   </select></label>
   <p role="status">{status}</p>
   {sites.filter(s=>service==='All'||s.services.includes(service)).map(site=>{
    const {manager,report,schedule}=capacityRights(user.roles,site.desk,can)
    const update=(patch,msg)=>change(site,patch,msg)
    return <section className="capacity-site" key={site.name}>
     <strong>{site.name} · {site.area}</strong>
     <p>{site.services.join(' · ')}</p>
     <b role="status">{availability(site,now)}</b> · {Math.max(0,Math.floor((now-site.updated)/60000))} min ago
     <p>Optional admission deposit · ₦{site.deposit.toLocaleString('en-NG')} TEST</p>
     {choose && <button type="button" onClick={()=>choose(site.name)}>Select receiving team</button>}
     {(manager || user.roles.some(r=>['doctor','receptionist'].includes(r))) && <button type="button" onClick={()=>update({alerts:[{at:Date.now(),by:user.name,visitNo},...site.alerts]},'Training alert sent. Await explicit acceptance.')}>Simulate incoming emergency</button>}
     {site.alerts.map((a,i)=><p key={a.at}>Incoming {a.visitNo} · {a.by} · {new Date(a.at).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos'})} WAT · {a.reply||'Awaiting response'}
       {!choose && (manager || user.roles.includes("nurse")) && !a.reply && ['Accept','Divert'].map(reply=><button key={reply} type="button" onClick={()=>update({alerts:site.alerts.map((x,j)=>i===j?{...x,reply:reply+' · '+user.name}:x)},reply)}>{reply}</button>)}</p>)}
     {!urgent && schedule && <details><summary>Arrange appointment · WAT</summary>
       <form onSubmit={e=>{
         e.preventDefault()
         try{const request=book(new FormData(e.currentTarget).get('slot'),site.slots,Date.now())
         update({slots:[...site.slots,{...request,visitNo}]},request.status)}catch(err){message(err.message)}
       }}><input required type="datetime-local" name="slot" aria-label="Appointment in Lagos time"/><button>Propose appointment</button></form>
       {site.slots.map((a,i)=><p key={i}>{a.visitNo} {a.slot.replace('T',' ')} · {a.status}
        {a.status.startsWith('Awaiting') && ['Confirmed in person','Confirmed by phone','Declined'].map(v=><button type="button" key={v} onClick={()=>update({slots:site.slots.map((x,j)=>i===j?{...x,status:v,by:user.name,answeredAt:Date.now()}:x)},v)}>{v}</button>)}</p>)}
     </details>}
     {!choose && (report || deposits) && <details><summary>Update receiving desk</summary>
       {report && <form onSubmit={e=>{
        e.preventDefault()
        update({beds:Number(new FormData(e.currentTarget).get('beds')),updated:Date.now(),reportedBy:user.name},'Capacity updated')
       }}><label>Staffed beds available<input name="beds" type="number" required min="0" max="999" defaultValue={site.beds}/></label><button>Report beds</button></form>}
       {manager && <form onSubmit={e=>{
         e.preventDefault()
         const f=new FormData(e.currentTarget)
         update({desk:f.has('desk'),area:f.get('address').trim(),managedBy:user.name},'Settings saved')
       }}><label>Training address<input name="address" required maxLength="160" defaultValue={site.area}/></label>

       <label><input name="desk" type="checkbox" defaultChecked={site.desk}/> Allow reception to report beds</label><button>Save settings</button></form>}
       {deposits && <form onSubmit={e=>{
         e.preventDefault()
         update({deposit:Number(new FormData(e.currentTarget).get('deposit')),depositBy:user.name},'Training deposit saved')
       }}><label>Optional deposit in naira · TEST<input name="deposit" type="number" min="0" max="10000000" required defaultValue={site.deposit}/></label><button>Save deposit</button></form>}
     </details>}
    </section>
   })}
 </section>
}
