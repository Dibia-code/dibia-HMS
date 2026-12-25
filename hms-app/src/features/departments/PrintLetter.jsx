import { useState } from 'react'
import { createPortal, flushSync } from 'react-dom'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { documentLetter } from './letters'
import './letter.css'

export function DocumentPrint({record, facility, training}) {
  const repo = useRepo()
  const {data:staff} = useLiveQuery(()=>repo.list('staff'),[repo])
  const {data:patients} = useLiveQuery(()=>repo.list('patients'),[repo])
  const letter = documentLetter(record)
  if (!letter) return null
  const id = record.data.signedBy
  const person = patients?.find(p=>p.id===letter.patient || p.dibiaId===letter.patient)
  if (person) letter.patient = [person.fullName,person.dibiaId].filter(Boolean).join(' · ')
  letter.signer = staff?.find(s=>s.id===id || s.authUserId===id)?.name ||
    (training && /^doctor-[AB]$/.test(id) ? 'Training doctor ' + id.slice(-1) : '')
  if (!letter.signer) return <p>Confirm the signing doctor in the staff directory before printing.</p>
  return <PrintLetter letter={letter} facility={facility} training={training}/>
}

export function PrintLetter({letter, facility, training}) {
  const [printing,setPrinting] = useState(false)
  if (!letter) return null
  const page = <article className="signed-paper">
    {training && <strong>TRAINING · Fictional data only</strong>}
    <h2>{facility}</h2>
    <p>{letter.date} · Ref {letter.ref}</p>
    <h3>{letter.title}</h3>
    <b>Patient · {letter.patient}</b>
    {letter.lines.map((line,i)=><p key={i}>{line}</p>)}
    {training && /^data:image\/png;base64,/.test(letter.sampleMark) && <img alt="Sample signature" width="145" src={letter.sampleMark}/>}
    <p>Signed electronically by {letter.signer}</p>
  </article>
  function print() {
    flushSync(()=>setPrinting(true))
    try { window.print() } finally { setPrinting(false) }
  }
  return <div>
    <details><summary>Preview {letter.title.toLowerCase()}</summary>{page}</details>
    <button type="button" className="btn btn-primary" onClick={print}>Print {letter.title.toLowerCase()}</button>
    {printing && createPortal(<div id="letter-print" className="single-document">{page}</div>,document.body)}
  </div>
}
