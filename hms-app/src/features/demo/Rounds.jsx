import {useState,useEffect} from 'react'
import {Link} from 'react-router-dom'
import {tasks,people,initial,change} from './rounds'
import './rounds.css'
import Practice from './Practice'

const time=t=>new Date(t).toLocaleTimeString('en-GB',{timeZone:'Africa/Lagos',hour:'2-digit',minute:'2-digit'})
export default function Rounds(){
 const [state,set]=useState(initial), [actor,as]=useState('admin'), [error,warn]=useState('')
 const [now,tick]=useState(Date.now)
 useEffect(()=>{const id=setInterval(()=>tick(Date.now()),5000);return ()=>clearInterval(id)},[])
 function act(op,task,fields){
  try{set(change(state,{op,task,actor,...fields},Date.now()));warn('')}
  catch(e){warn(e.message)}
 }
 return <main className="rounds">
  <header><Link to="/demo">← All demo roles</Link><b>TRAINING · LAGOS</b></header>
  <Practice/>
  <h1>Morning rounds</h1>
  <p>Medical ward · Fictional case 014 · Changes last until refresh. Switch roles to rehearse the handover.</p>
  <section><label>Act as<select value={actor} onChange={e=>{as(e.target.value);warn('')}}>{Object.entries(people).map(([key,name])=><option key={key} value={key}>{name}</option>)}</select></label>
  {actor==='admin'&&<button onClick={()=>act(state.enabled?'disable':'enable')}>{state.enabled?'Suspend and cancel open work':'Enable delegation'}</button>}
  <p>{!state.enabled?'Start with the facility admin to enable delegation.':actor==='admin'?'Switch to the consultant to assign work.':'Only eligible staff can take each task. Use your own identity.'}</p>
  {error&&<p role="alert">{error}</p>}</section>
  <div className="roundGrid"><div>{Object.entries(tasks).map(([key,rule])=>{
   const g=state.grants[key], status=g&&['assigned','review'].includes(g.status)&&now>=g.until?'expired':g?.status||'open'
   const canAssign=state.enabled&&actor==='chief'&&['open','expired','revoked'].includes(status)
   return <article key={key}>
    <small>{status.toUpperCase()} · {rule.review?'INDEPENDENT SIGNATURE':'ROUTINE'}</small><h2>{rule.title}</h2>
    {g&&<p>{people[g.person]} · until {time(g.until)} WAT{g.signer?' · Signed by '+people[g.signer]:''}</p>}
    {canAssign&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act('assign',key,{person:f.get('person'),hours:Number(f.get('hours')),reason:f.get('reason')})}}>
      <label>Assign to<select name="person">{rule.roles.map(id=><option key={id} value={id}>{people[id]}</option>)}</select></label>
      <label>Duration<select name="hours">{[1,4,8].map(h=><option key={h} value={h}>{h}h</option>)}</select></label>
      <label>Reason<select name="reason"><option>Ward round</option><option>Shift cover</option><option>Clinic backlog</option></select></label>
      <button>Assign task</button></form>}
    {status==='assigned'&&actor===g.person&&<button onClick={()=>act('submit',key)}>{rule.review?'Submit sample draft':'Complete list'}</button>}
    {status==='review'&&<p>Draft by {people[g.author]}. {key==='notes'?'Sample note · Observations entered, awaiting ward review.':'Sample referral · Review requested by the outpatient team.'}</p>}
    {status==='review'&&['registrar','chief'].includes(actor)&&actor!==g.author&&<button onClick={()=>act('sign',key)}>Review and sign sample</button>}
    {['assigned','review'].includes(status)&&['chief','admin'].includes(actor)&&<button className="secondary" onClick={()=>act('revoke',key)}>Revoke</button>}
   </article>
  })}</div><aside><h2>Activity · WAT</h2>{!state.log.length&&<p>Assignments and signatures will appear here.</p>}
   {state.log.map((e,i)=><article key={i}><small>{time(e.at)} · {people[e.actor]}</small><p>{e.event}</p>{tasks[e.task]?.title}</article>)}
  </aside></div>
 </main>
}
