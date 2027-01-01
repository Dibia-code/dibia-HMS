import {CardReader} from './CardReader'
import {useEffect,useRef,useState} from 'react'
import {signSvg} from './sign'
import logo from '../care/dibia-white.svg?raw'
import {useToast} from '@/components/feedback/Toast'
import {Scanner,Sheet} from './Scan'
import {places,link,parseLink} from './links'

const prefix='dibia.demo.arrival.'
const lifetime=900000
function arrivals(station){
  if(!station)return []
  const rows=[]
  const keyPrefix=prefix+station.place+':'+station.desk+':'
  try{
    for(const key of Object.keys(localStorage)){
      if(!key.startsWith(prefix))continue
      const row=JSON.parse(localStorage.getItem(key))
      if(!row || row.at<Date.now()-lifetime){localStorage.removeItem(key);continue}
      if(key.startsWith(keyPrefix))rows.push(row)
    }
  }catch{ return [] }
  return rows.sort((a,b)=>a.at-b.at)
}
function send(station,kind,id){
  const key=prefix+station.place+':'+station.desk+':'+id
  localStorage.setItem(key,JSON.stringify({kind,at:Date.now(),id}))
  window.dispatchEvent(new Event('station-change'))
}
function useStatus(station){
  const [,refresh]=useState(0)
  useEffect(()=>{
    const update=()=>refresh(n=>n+1)
    const timer=setInterval(update,15000)
    window.addEventListener('storage',update)
    window.addEventListener('station-change',update)
    return ()=>{clearInterval(timer);window.removeEventListener('storage',update);window.removeEventListener('station-change',update)}
  },[])
  return arrivals(station)
}
export function PatientStation({member,go,page,returning}){
  const [station,show]=useState(()=>parseLink(location.href,location.origin))
  const [id,newId]=useState(()=>crypto.randomUUID())
  const state=useStatus(station).find(row=>row.id===id)?.kind
  const [submitted,submit]=useState(false)
  useEffect(()=>{if(!member)submit(false)},[member])
  const emergency=station?.place==='Emergency'
  useEffect(()=>{
    if(station && member && !emergency && station.place!=='Bed' && !submitted){
      send(station,member.example?'Returning patient':'First visit',id)
      submit(true)
    }
  },[station,member,emergency,submitted,id])
  if(!station)return <div className="station-card"><Scanner onRead={show} label="Scan a facility QR"/></div>
  return <section className="station-card">
    <strong>Demo Hospital · {station.place} {station.desk}</strong>
    <button onClick={()=>{show(null);newId(crypto.randomUUID());submit(false);history.replaceState(null,'',location.pathname)}}>Dismiss</button>
    {station.place==='Bed'?<p>Staff only. Scan from the authorised ward worklist. No patient information is in this code.</p>:
      emergency?<><p>Get staff immediately or call 112. Do not wait for check-in. This demo cannot summon help.</p>
        <button onClick={()=>send(station,'Companion requesting help',id)}>Practise asking for someone else</button>
        <button onClick={()=>send(station,'Patient requesting help',id)}>Practise asking for myself</button></>:
      !member?<><p>Your Dibia ID is free. The facility sets its own registration fees. Use fictional details only.</p>
        {page!=='create'&&<button onClick={()=>go('create')}>Register free</button>}
        <button onClick={returning}>Use returning sample patient</button></>:<p>{member.name} · {member.number}</p>}
    {station.place!=='Bed'&&<p role="status">{state && 'Ticket '+id.slice(0,5).toUpperCase()+' · '}{state==='confirmed'?'Arrival confirmed.':state?'Sample arrival waiting for staff confirmation.':''} Practice only · staff updates appear in another tab of this browser, not on a separate device.</p>}
  </section>
}
export function ShowCode({place,desk,close}){
  const url=link(location.origin,place,desk)
  const svg=signSvg(location.origin,place,desk,logo)
  const image='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  return svg?<>
    <img className="station-sign" width="100%" src={image} alt={`Demo Hospital · ${place} ${desk} · station sign`}/>
    <div className="station-card"><a href={image} download={`Dibia-${place}-${desk}.svg`}>Download sign</a><button onClick={()=>window.print()}>Print A4</button>
    {place!=='Bed'&&<a href={url} target="_blank" rel="noopener noreferrer" onClick={close}>Try in another tab</a>}</div></>:<p>Enter a short desk or room label. Use letters, numbers, spaces or hyphens.</p>
}
export function StaffStation({label}){
  const initial=places.find(p=>label.toLowerCase().startsWith(p.toLowerCase()))||({Doctors:'Consultation',Dispensing:'Pharmacy'}[label]||'Facility')
  const [open,set]=useState(false)
  const [place,choose]=useState(initial)
  const [desk,number]=useState('1')
  const [note,say]=useState('')
  const station={place,desk}
  const waiting=useStatus(station).filter(row=>row.kind!=='confirmed')
  const seen=useRef(new Set())
  const toast=useToast()
  useEffect(()=>{
    const count=waiting.filter(row=>!seen.current.has(row.id)).length
    if(count)toast.info(`${place} ${desk} · ${count} new sample ${count===1?'arrival':'arrivals'}`,{duration:2800})
    seen.current=new Set(waiting.map(row=>row.id))
  },[waiting,toast,place,desk])
  function scan(s){
    if(s.place==='Bed'){if(!window.dispatchEvent(new CustomEvent('dibia-bed',{detail:s,cancelable:true})))return;say('Scan the bed from Ward rounds or Nursing to check the current occupant.');return}
    choose(s.place);number(s.desk);say('Viewing sample arrivals for '+s.place+' '+s.desk)
  }
  return <>
    <div className="station-tools"><button className="station-action" onClick={()=>set(true)}>Show QR</button><Scanner onRead={scan}/><CardReader/></div>
    {open&&<Sheet close={()=>set(false)}><h2>Station QR</h2>
      <label>Facility or service<select value={place} onChange={e=>choose(e.target.value)}>{places.map(p=><option key={p}>{p}</option>)}</select></label>
      <label>Desk or room · no patient names<input maxLength={30} value={desk} onChange={e=>number(e.target.value)}/></label>
      <ShowCode place={place} desk={desk} close={()=>set(false)}/></Sheet>}
    {(note||waiting.length>0)&&<div className="station-card" role="status" style={{flexBasis:'100%',margin:0,maxHeight:'30vh',overflow:'auto'}}>
      {note&&<button onClick={()=>say('')}>{note} ×</button>}
      {waiting.map(row=><div key={row.id}><strong>{place} {desk} · {row.kind} · {row.id.slice(0,5).toUpperCase()}</strong>{' '}
        <button onClick={()=>send(station,'confirmed',row.id)}>Confirm arrival</button></div>)}
    </div>}
  </>
}
