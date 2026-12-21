import {findPossibleDuplicates} from './patients.js'

export function previewImport(text,patients){
  const lines=text.trimEnd().split(/\r?\n/)
  if(!text.trim()||lines.length>100||text.length>50000) throw Error('Paste 1 to 100 rows at a time.')
  const used=new Set(patients.flatMap(p=>[p.importSource,...(p.legacy||[]).map(e=>e.sourceId)]))
  return lines.map((line,index)=>{
    const columns=line.split('\t').map(value=>value.trim())
    const [sourceId,firstName,surname,dob,phone,sex]=columns
    const fail=error=>({row:index+1,error})
    if(columns.length!==6 || !/^[a-zA-Z0-9_-]{1,60}$/.test(sourceId) ||
      ![firstName,surname].every(name=>/^[\p{L}][\p{L} .’'-]{0,69}$/u.test(name)) ||
      !/^(?:0[0-9]{10}|\+234[0-9]{10})$/.test(phone) || !['male','female'].includes(sex)) return fail('Check the six fields and Nigerian phone number')
    const date=new Date(dob+'T00:00:00Z')
    if(!/^\d{4}-\d{2}-\d{2}$/.test(dob)||!Number.isFinite(+date)||date.toISOString().slice(0,10)!==dob||date>Date.now()||date.getUTCFullYear()<1900)return fail('Invalid date of birth')
    if(used.has(sourceId))return fail('Already imported')
    used.add(sourceId)
    const entry={sourceId,firstName,surname,dob,phone,sex,fullName:firstName+' '+surname}
    const close=new Set(findPossibleDuplicates(patients,entry))
    const matches=patients.filter(p=>close.has(p)||((p.dob||p.dateOfBirth)===dob && p.phone?.replace(/\D/g,'').slice(-10)===phone.slice(-10)))
    return {row:index+1,entry,matches}
  })
}
export function linkRecord(patient,entry){
  if(patient.importSource===entry.sourceId || patient.legacy?.some(e=>e.sourceId===entry.sourceId))throw Error('Already imported')
  return {...patient,legacy:[...(patient.legacy||[]),entry]}
}
export const unlinkRecord=(patient,id)=>({...patient,legacy:patient.legacy.filter(e=>e.sourceId!==id)})
