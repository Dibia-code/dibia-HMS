// Fictional exercise only. These identities never enter the staff session.
export const tasks = {
  notes: { title:'Prepare ward notes', result:'Ward notes prepared', roles:['registrar','house','student'], review:true },
  list: { title:'Prepare the follow-up list', result:'Follow-up list prepared', roles:['registrar','house','nurse'], review:false },
  referral: { title:'Draft a referral letter', result:'Referral drafted', roles:['registrar','house'], review:true }
}
export const people = {
  chief:'Dr Nneka · Consultant', registrar:'Dr Musa · Registrar', house:'Dr Tolu · House officer',
  nurse:'Ada · Nurse', student:'Ife · Student', admin:'Bisi · Facility admin'
}
export const initial = () => ({ enabled:false, grants:{}, log:[] })
export function change(state, request, now) {
  const {actor,task,person,op,hours,reason}=request
  const fail=message=>{throw Error(message)}
  if(!Number.isSafeInteger(now)||now<1||!Object.hasOwn(people,actor)) fail('Unknown identity or clock')
  const write=(event,patch)=>({...state,...patch,log:[{event,actor,at:now,task,person},...state.log]})
  if(op==='enable'||op==='disable'){
    if(actor!=='admin')fail('Facility administration only')
    if(state.enabled===(op==='enable'))fail('Policy unchanged')
    return write(op==='enable'?'Delegation enabled':'Delegation suspended. Open work cancelled.',{
      enabled:op==='enable', grants:op==='enable'?state.grants:Object.fromEntries(
        Object.entries(state.grants).map(([key,g])=>[key,g.status==='done'?g:{...g,status:'revoked'}]))
    })
  }
  if(!state.enabled||!Object.hasOwn(tasks,task))fail('Delegation unavailable')
  const rule=tasks[task], g=state.grants[task]
  const update=(text,next)=>write(text,{grants:{...state.grants,[task]:next}})
  if(op==='assign'){
    if(actor!=='chief'||!rule.roles.includes(person)||![1,4,8].includes(hours)||
      !['Ward round','Shift cover','Clinic backlog'].includes(reason))fail('Check authority, qualifications, duration and reason')
    if(g && (g.status==='done'||(g.status!=='revoked'&&g.until>now)))fail('Task already assigned or complete')
    return update('Assigned to '+people[person]+' · '+reason+' · '+hours+'h',{person,until:now+hours*3600000,status:'assigned',by:actor})
  }
  if(!g||g.status==='revoked'||g.status==='done'||g.until<=now)fail('Assignment closed or expired')
  if(op==='revoke'&&['admin','chief'].includes(actor))return update('Assignment revoked',{...g,status:'revoked'})
  if(op==='submit'&&actor===g.person&&g.status==='assigned'&&rule.roles.includes(actor)){
    return update(rule.result,{...g,status:rule.review?'review':'done',author:actor})
  }
  if(op==='sign'&&g.status==='review'&&['chief','registrar'].includes(actor)&&actor!==g.author){
    return update('Reviewed and signed',{...g,status:'done',signer:actor})
  }
  fail('Use the assigned staff member or an independent qualified reviewer')
}
