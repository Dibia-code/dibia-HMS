import {FacilityScans} from './FacilityScans'
import {useState} from 'react'
import {useRepo} from '@/data/RepositoryContext'
import {useAuth} from '@/auth/AuthContext'
import {Button,Card,Modal,useToast} from '@/components'
import {newDibiaId} from '@/lib/ids'
import {previewImport,linkRecord,unlinkRecord} from '@/lib/legacy'

export default function LegacyImport({patients}){
  const [open,setOpen]=useState(false)
  const [text,setText]=useState('')
  const [trial,setTrial]=useState(false)
  const [busy,setBusy]=useState(false)
  const {can,user}=useAuth()
  const toast=useToast()
  const repo=useRepo()
  if(!patients||!can('patients.manage'))return null
  const scoped=patients.filter(p=>p.hospitalId===user.hospitalId && (!user.branchId||user.branchId===p.branchId))
  if(!can('settings.manage'))return import.meta.env.VITE_LEGACY_SCANS === 'true' ? <FacilityScans patients={scoped} temporary/> : null
  const rows=trial?previewImport(text,scoped):[]
  function preview(){
    try{previewImport(text,scoped);setTrial(true)}
    catch(e){toast.error(e.message)}
  }
  async function commit(row,target,undo=false){
    if(busy)return
    setBusy(true)
    try {
      const current=(await repo.list('patients')).filter(p=>p.hospitalId===user.hospitalId && (!user.branchId||user.branchId===p.branchId))
      const match=current.find(p=>p.id===target?.id)
      if(target && (!match || match.revision!==target.revision))throw Error('Record changed. Review again.')
      if(undo){
        await repo.update('patients',match.id,{legacy:unlinkRecord(match,row.sourceId).legacy})
      }else{
        const check=previewImport(text,current)[row.row-1]
        if(check.error||JSON.stringify(check.matches.map(p=>p.id))!==JSON.stringify(row.matches.map(p=>p.id)))throw Error('Matches changed. Review again.')
        const entry={...check.entry,importedAt:new Date().toISOString(),importedBy:user.userId}
        if(match)await repo.update('patients',match.id,{legacy:linkRecord(match,entry).legacy})
        else await repo.create('patients',{...entry,importSource:entry.sourceId,branchId:user.branchId||repo.branchId,
          lastName:entry.surname,dateOfBirth:entry.dob,dibiaId:newDibiaId(),revision:0})
      }
      toast.success(undo?'Link removed':'Saved on this device. Check sync before continuing.')
    }catch(e){toast.error(e.message)}
    finally{setBusy(false)}
  }
  return <Card>
    {import.meta.env.VITE_LEGACY_SCANS === 'true' && <FacilityScans patients={scoped}/>}
    <Button variant="quiet" onClick={()=>setOpen(true)}>Import old patient records</Button>
    {open && <Modal title="Review legacy records" onClose={()=>{if(!busy){setText('');setTrial(false);setOpen(false)}}}>
      <p>Use fictional data. Paste up to 100 spreadsheet rows without a header, in this order.</p>
      <p>Old ID · First name · Surname · Birth date (YYYY-MM-DD) · Phone · Sex (male or female)</p>
      <textarea aria-label="Tab-separated patient rows" rows={5} style={{width:'100%'}} disabled={busy} value={text} onChange={e=>{setText(e.target.value);setTrial(false)}}/>
      <Button disabled={busy} onClick={preview}>Trial run</Button>
      {trial && <p>{rows.length} rows · {rows.filter(r=>r.error).length} rejected or already imported. Confirm identity before linking. Links keep the existing chart unchanged.</p>}
      {rows.map(row=><div key={row.row} className="mb-3">
        <strong>Row {row.row} · {row.error||row.entry.fullName}</strong>
        {!row.error && <>
          <p>{row.entry.sourceId} · {row.entry.dob} · {row.entry.phone}</p>
          {row.matches.map(p=><p key={p.id}>{p.fullName} · {p.dibiaId} · {p.dob} · {p.phone}
            <Button variant="quiet" disabled={busy} onClick={()=>commit(row,p)}>Link to this chart</Button></p>)}
          <Button disabled={busy} onClick={()=>commit(row)}>{row.matches.length?'Confirmed different person · Create separate chart':'Create chart'}</Button>
        </>}
      </div>)}
      <h3>Linked records</h3>
      {scoped.flatMap(p=>(p.legacy||[]).map(e=><p key={p.id+e.sourceId}>{p.dibiaId} · {e.sourceId} · {e.fullName}
        <Button disabled={busy} variant="quiet" onClick={()=>commit(e,p,true)}>Undo link</Button></p>))}
    </Modal>}
  </Card>
}
