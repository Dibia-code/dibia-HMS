import {useState} from 'react'
import {patientLabel,patientsOf,selectRecords,sections,printable} from './patientArchive'

export function ArchiveReader({archive,hospital,close}) {
  const [id,pick]=useState('')
  const [all,toggle]=useState(false)
  const [keys,set]=useState(Object.keys(sections))
  const [query,search]=useState('')
  const patients=patientsOf(archive,hospital)
  if (!patients.length) return <p>No patient records available for this facility.</p>
  const matches=patients.filter(p=>patientLabel(p).toLowerCase().includes(query.toLowerCase()))
  function output(print) {
    if (!window.confirm('Confidential facility records. Use a secure destination and collect all printed pages. Continue?')) return
    const records=selectRecords(archive,hospital,all?null:id,keys)
    const data=print ? printable(records,archive.created,hospital) : JSON.stringify({facility:hospital,created:archive.created,sections:keys,records})
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob([data],{type:print?'text/html;charset=utf-8':'application/json'}))
    if(print) { link.target='_blank'; link.rel='noopener noreferrer' }
    else link.download='Facility-patient-records.json'
    document.body.appendChild(link)
    link.click()
    link.remove()
    setTimeout(()=>URL.revokeObjectURL(link.href),60000)
  }
  return <fieldset>
    <legend>Print or download from the approved archive</legend>
    <p>Includes patient details plus selected linked rows. Keep the original archive for scans, files and other tables. For internal use only.</p>
    <label><input type="checkbox" checked={all} onChange={e=>toggle(e.target.checked)}/> All {patients.length} patients</label>
    {!all && <>
      <label>Find by name or ID<input value={query} onChange={e=>{search(e.target.value);pick('')}}/></label>
      <label>Confirm patient<select value={id} onChange={e=>pick(e.target.value)}>
        <option value="">Choose a patient</option>
        {matches.slice(0,100).map(p=><option value={p.id} key={p.id}>{patientLabel(p)}</option>)}
      </select></label>
      {matches.length>100 && <p>Showing the first 100. Type more to narrow your search.</p>}
    </>}
    {Object.entries(sections).map(([key,label])=><label key={key}>
      <input type="checkbox" checked={keys.includes(key)} onChange={e=>set(e.target.checked?[...keys,key]:keys.filter(k=>k!==key))}/> {label}
    </label>)}
    <button type="button" disabled={!all&&!id} onClick={()=>output(true)}>Open print or PDF view</button>
    <button type="button" disabled={!all&&!id} onClick={()=>output(false)}>Download selection (JSON)</button>
    <button type="button" onClick={close}>Close archive</button>
  </fieldset>
}
