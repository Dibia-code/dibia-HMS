import {useState} from 'react'
import {useSyncEngine} from '@/data/RepositoryContext'
import {useAuth} from '@/auth/AuthContext'
import ScanQueue from './ScanQueue'
import {uniqueMatch} from './scanGroups'

export function FacilityScans({patients,temporary=false}){
  const {user}=useAuth()
  const {remote}=useSyncEngine()
  const [operatorKind,kind]=useState('staff')
  const [email,set]=useState('')
  const [notice,say]=useState('')
  if(!remote.configured || !user.branchId)return null
  async function post(path,body){
    const response=await remote.request(remote.baseUrl+path,{method:'POST',credentials:'include',body,
      headers:{'Content-Type':body.type||'application/json',...(temporary?{'X-Dibia-Import':'temporary'}:{})}})
    const result=await response.json().catch(()=>({}))
    if(!response.ok)throw Error(result.message||'Upload unavailable. Check access and try again.')
    return result
  }
  async function approve(revoke){
    try {
      const result=await post(revoke==='one'?'/scan-grants/remove':revoke?'/scan-grants/revoke':'/scan-grants',JSON.stringify({email,operatorKind}))
      say(revoke==='one'?(result.revoked?'Import approval removed.':'No active approval found.'):revoke?'Branch approvals revoked.':operatorKind==='staff'?'Staff member can now attach files here until you remove access.':'Share this one-hour code with the approved operator only. '+result.id)
    }catch(e){say(e.message)}
  }
  return <details><summary>Import scans, photos and PDFs</summary>
    <ScanQueue key={JSON.stringify([user.userId,user.branchId,user.hospitalId])}
      match={code=>{
        const p=uniqueMatch(patients,code)
        return p&&{id:p.id,name:p.fullName,dob:p.dob||p.dateOfBirth,dibiaId:p.dibiaId}
      }}
      upload={(id,file)=>post('/legacy-scans/'+encodeURIComponent(id),file)}/>
    {!temporary&&user.roles.some(r=>['facility_admin','ceo_owner','super_admin'].includes(r))&&<details>
      <summary>Manage import access</summary>
      <label>Who is helping? <select value={operatorKind} onChange={e=>{kind(e.target.value);set('');say('')}}>
        <option value="staff">Staff in this branch</option><option value="platform">Dibia team</option>
      </select></label>
      {operatorKind==='staff'?<p>Staff with patient registration access can attach files in this branch until you remove access, even when the Dibia team is away. Their other permissions stay the same.</p>:<p>For one hour this named operator can match patients by exact ID and attach files in this branch. They cannot browse the patient list or download these files through this approval.</p>}
      <label>Work email <input type="email" value={email} onChange={e=>set(e.target.value)}/></label>
      <button type="button" disabled={!email.trim()} onClick={()=>approve(false)}>{operatorKind==='staff'?'Allow imports':'Approve for one hour'}</button>
      <button type="button" disabled={!email.trim()} onClick={()=>approve('one')}>Remove this person’s approval</button>
      <button type="button" onClick={()=>{if(window.confirm('Remove all staff and Dibia import approvals for this branch?'))approve(true)}}>Revoke all branch approvals</button>
      <p role="status">{notice}</p>
    </details>}
  </details>
}

export function StoredScans({patient}) {
  const {remote}=useSyncEngine()
  const [files,set]=useState([])
  const [message,say]=useState('')
  const path=remote.baseUrl+'/legacy-scans/'+encodeURIComponent(patient.id)
  async function read(file){
    try{
      const res=await remote.request(path+(file?'/'+encodeURIComponent(file):''),{credentials:'include',cache:'no-store'})
      if(!res.ok)throw Error('Check your connection and access to this branch.')
      if(!file){
        const rows=await res.json()
        set(rows)
        say(rows.length?'Download only to a secure device.':'No imported files.')
      }else{
        const a=document.createElement('a')
        a.href=URL.createObjectURL(await res.blob())
        a.download=file
        a.click()
        setTimeout(()=>URL.revokeObjectURL(a.href),60000)
      }
    }catch(e){say(e.message)}
  }
  if(!remote.configured)return null
  return <div>
    <button type="button" onClick={()=>read()}>Find imported files</button>
    <p role="status">{message}</p>
    {files.map((f,i)=><button type="button" key={f.file} onClick={()=>read(f.file)}>
      Download {i+1} · {f.file.split('.').pop()} · {new Date(f.created_at).toLocaleString()}
    </button>)}
  </div>
}
