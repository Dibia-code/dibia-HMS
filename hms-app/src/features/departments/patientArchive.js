export const sections = {
  visits:'Visits and signed notes', appointments:'Appointments', diagnostic_orders:'Diagnostic orders',
  prescriptions:'Prescriptions', dispensings:'Dispensing', surgeries:'Surgeries', payments:'Payments'
}
export function patientsOf(archive, hospital) {
  if (!hospital || archive?.format !== 1 || archive.facility !== hospital) return []
  return (archive.tables.patients || []).filter(p=>p.id && p.hospital_id===hospital && !p.is_deleted)
}

export function selectRecords(archive, hospital, id, keys) {
  const patients = patientsOf(archive,hospital).filter(p=>id===null || p.id===id)
  if (!patients.length) throw Error('No matching patients')
  const index = new Map(patients.map(p=>[p.id,{patient:p,records:{}}]))
  for (const key of keys) {
    if (!Object.hasOwn(sections,key)) throw Error('Unknown section')
    for (const row of archive.tables[key] || []) {
      const entry = index.get(row.patient_id)
      if (!entry || row.hospital_id!==hospital || row.is_deleted) continue
      const {attributes={}, ...fields} = row
      const {clinical, ...details} = attributes || {}
      const record = {...details,...fields}
      if (key==='visits' && clinical) {
        record.consultation=clinical.consultation
        record.rounds=clinical.rounds
      }
      ;(entry.records[key] ||= []).push(record)
    }
  }
  return [...index.values()]
}
export function patientLabel(p) {
  return [p.first_name,p.last_name,p.dibia_id || p.id].filter(Boolean).join(' · ')
}
function escape(value) {
  return String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
}
function render(value) {
  if (!value || typeof value !== 'object') return escape(value ?? '')
  if (Array.isArray(value)) return value.map(v=>'<article>'+render(v)+'</article>').join('')
  return Object.entries(value).filter(([,v])=>v!=null && v!=='').map(([k,v])=>
    '<div><b>'+escape(k.replaceAll('_',' '))+'</b> '+render(v)+'</div>').join('')
}
export function printable(records, created, hospital) {
  return `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none';style-src 'unsafe-inline'">
  <title>Dibia facility records</title><style>body{font:15px/1.5 system-ui;margin:6%;overflow-wrap:anywhere}
  section+section{break-before:page} h2,h3{break-after:avoid} div{padding-left:1em;white-space:pre-wrap}
  article{border-top:1px solid #aaa;padding:1em 0} b{margin-right:1em} @media print{aside{display:none}}</style>
  <aside>Use your browser’s Print command to print or save as PDF.</aside>`+
  records.map(({patient:p,records:items})=>`<section><h2>${escape(patientLabel(p))}</h2>
  <p>Confidential · Internal facility copy · ${escape(hospital)} · ${escape(created)}</p>
  <p>Selected linked rows only. Files and unlinked data remain in the archive. Check dates and status before use.</p>
  ${render(p)}${Object.entries(items).map(([key,rows])=>'<h3>'+sections[key]+'</h3>'+render(rows)).join('')}</section>`).join('')
}
