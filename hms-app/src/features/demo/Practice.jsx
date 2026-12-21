import {useState} from 'react'
import {advance} from './practice'
const cases=Object.values(import.meta.glob('./practice/*.js',{eager:true,import:'default'}))
export default function Practice(){
 const [key,select]=useState(''), [records,save]=useState({}), [actor,as]=useState(''), [message,warn]=useState('')
 const flow=cases.find(x=>x.id===key)
 const history=records[key]||[], step=flow?.steps[history.length]
 function reset(){warn('');as('')}
 function attempt(choice){
  try{
   const next=advance(flow,history,actor,choice)
   save({...records,[key]:next});reset()
  }catch(e){warn(e.message)}
 }
 return <div>
  <section>
   <label>Department exercises<select value={key} onChange={e=>{select(e.target.value);reset()}}>
    <option value="">Choose a fictional case</option>
    {cases.map(x=><option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}
   </select></label>
   <p>Rehearse a handover or try an unsafe choice. No real orders, approvals or external submissions.</p>
  </section>
  {flow&&<article>
   <small>SIMULATION · {history.length} / {flow.steps.length} STEPS</small>
   <h2>{flow.name}</h2><p>{flow.summary}</p>
   {step?<div>
    <h3>{step.title}</h3>
    <label>Act as<select value={actor} onChange={e=>{as(e.target.value);warn('')}}>
     <option value="">Choose staff</option>
     {step.roles.map(r=><option key={r}>{r}</option>)}
    </select></label>
    <p>{step.distinct?'Two different people must confirm.':'Choose the action for this step.'}</p>
    {Object.keys(step.options).map(choice=><button key={choice} disabled={!actor} onClick={()=>attempt(choice)}>{choice}</button>)}
    {message&&<p role="alert">Blocked · {message}</p>}
   </div>:<p role="status">Exercise complete · {flow.outcome}</p>}
   <ol>{history.map(h=><li key={h.action}><b>{h.actor}</b> · {h.action} · {h.choice}</li>)}</ol>
   <button className="secondary" onClick={()=>{save({...records,[key]:[]});reset()}}>Restart exercise</button>
  </article>}
 </div>
}
