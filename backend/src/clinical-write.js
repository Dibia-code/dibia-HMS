import {isDeepStrictEqual as same} from 'node:util'

export function clinicalWriteAllowed(visit,next,actor) {
  if(!visit || actor.permDenies?.includes('clinical.workspace'))return false
  const old=visit.clinical || {}
  const care=next.clinical
  if(!care || care.revision!==(old.revision || 0)+1)return false
  const keys=[...new Set([...Object.keys(old),...Object.keys(care)])].filter(k=>k!=='revision' && !same(old[k],care[k]))
  if((!keys.length && same(visit.vitals,next.vitals)) || !same(visit.route,next.route))return false
  if(keys.includes('acknowledgements')){
    const previous=old.acknowledgements || {}
    const incoming=care.acknowledgements || {}
    const added=Object.keys(incoming).filter(k=>!Object.hasOwn(previous,k))
    return keys.length===1 && actor.roles.includes('nurse') && added.length===1 &&
      Object.keys(previous).every(k=>same(previous[k],incoming[k])) &&
      !!old.rounds?.some(r=>r.id===added[0]) && incoming[added[0]]?.authorId===actor.id
  }
  if(keys.includes('triage')){
    const entry=care.triage
    return actor.roles.includes('nurse') && visit.status!=='closed' && !old.consultation &&
      keys.every(k=>['triage','triageHistory'].includes(k)) && entry?.authorId===actor.id &&
      !!entry.vitals?.pulse && !!entry.vitals?.temperature && !!entry.vitals?.bloodPressure &&
      same(entry.vitals,next.vitals) && (!old.triage || !!entry.vitals.reason?.trim()) &&
      same(care.triageHistory || [],[...(old.triageHistory || []),...(old.triage?[old.triage]:[])])
  }
  const assigned=visit.route?.doctorId
  if(!actor.roles.includes('doctor') || (assigned && ![actor.id,actor.staffId].includes(assigned)) ||
    (!assigned && visit.route?.doctor && visit.route.doctor!==actor.name))return false
  return keys.every(key=>{
    if(visit.status==='closed' && key!=='addenda')return false
    if(['draft','roundDraft'].includes(key))return care[key]===null || care[key]?.authorId===actor.id
    if(key==='consultation')return !old.consultation && care.consultation?.authorId===actor.id && !!care.consultation.fields
    if(!['rounds','addenda','orders'].includes(key))return false
    const before=old[key] || [], after=care[key]
    return Array.isArray(after) && after.length===before.length+1 && same(after.slice(0,-1),before) && after.at(-1)?.authorId===actor.id
  })
}
