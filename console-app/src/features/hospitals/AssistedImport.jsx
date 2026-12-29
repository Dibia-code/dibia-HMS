import {useState} from 'react'
import ScanQueue from '../../../../hms-app/src/features/reception/ScanQueue'
import {RemoteConsoleClient} from '@/data/remoteClient'
export function AssistedImport({hospital}){
  const [grant,set]=useState('')
  const api=new RemoteConsoleClient()
  const base='/platform/tenants/'+encodeURIComponent(hospital)+'/scans/'+encodeURIComponent(grant)
  return <details>
    <summary>Help import patient files</summary>
    <label>Branch approval code <input value={grant} onChange={e=>set(e.target.value.trim())}/></label>
    {/^[a-f0-9-]{36}$/.test(grant)&&<ScanQueue key={hospital+grant}
      match={async code=>{
        const row=await api.request(base+'/match',{method:'POST',body:JSON.stringify({code})})
        return {id:row.id,name:[row.first_name,row.last_name].join(' '),dob:row.date_of_birth?.slice(0,10),dibiaId:row.dibia_id}
      }}
      upload={(patient,file)=>api.request(base+'/upload/'+encodeURIComponent(patient),{method:'POST',body:file,headers:{'Content-Type':file.type}})}/>}
  </details>
}
