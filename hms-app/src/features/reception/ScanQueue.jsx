import {useState,useRef} from 'react'
import {groupFiles} from './scanGroups'

function preview(file) {
  const url=URL.createObjectURL(file)
  window.open(url,'_blank','noopener,noreferrer')
  setTimeout(()=>URL.revokeObjectURL(url),60000)
}
export default function ScanQueue({match,upload}) {
  const [groups,set]=useState([])
  const [message,say]=useState('')
  const [patient,select]=useState(null)
  const [busy,wait]=useState(false)
  const [code,type]=useState('')
  const lock=useRef(false)
  const current=groups[0]
  function show(list) {
    set(list)
    select(null)
    type(list[0]?.code||'')
  }
  function choose(e) {
    const files=Array.from(e.target.files)
    e.target.value=''
    if (!files.length)return
    const valid=files.filter(f=>['image/jpeg','image/png','application/pdf'].includes(f.type)&&f.size>0&&f.size<=10485760)
    say(valid.length===files.length?'':`${files.length-valid.length} unsupported or oversized files skipped. Check your folder.`)
    show(groupFiles(valid))
  }
  async function run(fn) {
    if(lock.current)return
    lock.current=true
    wait(true)
    say('')
    try {await fn()}catch(e){say(e.message)}finally{wait(false);lock.current=false}
  }
  function find() {
    run(async()=>{
      const result=await match(code.trim())
      if (!result)throw Error('No unique match. Check the ID or register the patient first.')
      select(result)
    })
  }
  function save(){
    run(async()=>{
      let remaining=current.files
      for (const file of current.files) {
        const result=await upload(patient.id,file)
        remaining=remaining.slice(1)
        set([{...current,files:remaining},...groups.slice(1)])
        say(result.duplicate?'Already filed. Skipping duplicate.':`${remaining.length} files left for this patient.`)
      }
      show(groups.slice(1))
      say('Group complete. Identical files for this patient are stored once.')
    })
  }
  return <fieldset disabled={busy}>
    <legend>Bring in older records</legend>
    <p>Use one folder per patient, named with their old ID or Dibia ID. Check every page. One patient per PDF. JPG, PNG or PDF up to 10 MB each.</p>
    {!current ? <>
      <label>Choose photos or documents <input type="file" multiple accept="image/jpeg,image/png,application/pdf" onChange={choose}/></label>
      <label>Choose a folder <input type="file" multiple webkitdirectory="" onChange={choose}/></label>
    </> : <>
      <p>{groups.length} groups left · {current.files.length} files in this group</p>
      <ul style={{maxHeight:180,overflow:'auto'}}>{current.files.map((file,i)=><li key={i}>
        <button type="button" onClick={()=>preview(file)}>Preview {file.name}</button>
        <button type="button" onClick={()=>show(current.files.length===1 ? groups.slice(1):[{...current,files:current.files.filter(f=>f!==file)},...groups.slice(1)])}>Skip file</button>
      </li>)}</ul>
      <label>Old ID or Dibia ID <input value={code} onChange={e=>{type(e.target.value);select(null)}}/></label>
      <button type="button" disabled={!code.trim()} onClick={find}>Find patient</button>
      {patient && <div>
        <p><strong>{patient.name}</strong> · {patient.dibiaId} · Born {patient.dob||'date unknown'}</p>
        <label><input type="checkbox" checked={!!patient.checked} onChange={e=>select({...patient,checked:e.target.checked})}/> I checked each file and two patient identifiers.</label>
        <button type="button" disabled={!patient.checked} onClick={save}>Attach {current.files.length} files to {patient.name}</button>
      </div>}
      {groups.length>1 && <button type="button" onClick={()=>show([...groups.slice(1),current])}>Review later</button>}
      <button type="button" onClick={()=>{show([]);say('Remaining files cleared from this screen. Previously filed documents are unchanged.')}}>Clear remaining files</button>
    </>}
    <p role="status">{busy?'Working…':message}</p>
  </fieldset>
}
