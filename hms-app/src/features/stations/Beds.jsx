import {useEffect,useState} from 'react'
import {bedName,bedVisit} from './links'
import {Sheet,Scanner} from './Scan'
import {ShowCode} from './Stations'

export function Beds({rows,open}){
  const [desk,choose]=useState('')
  const [error,say]=useState('')
  const beds=[...new Set(rows.map(bedName).filter(Boolean))]
  function read(station){
    const visit=station.place==='Bed'&&navigator.onLine&&bedVisit(rows,station.desk)
    if(!visit)return say('No unique active match in this online worklist. Check the placement and use search.')
    say('')
    open(visit)
  }
  useEffect(()=>{
    function handle(e){e.preventDefault();read(e.detail)}
    window.addEventListener('dibia-bed',handle)
    return ()=>window.removeEventListener('dibia-bed',handle)
  })
  return <div className="station-card"><Scanner label="Scan bed" onRead={read}/>
    <button disabled={!beds.length} onClick={()=>choose(beds[0])}>Show bed QR</button>
    <small>Sample placements only. Verify the patient’s identity at the bedside.</small>
    {error&&<p role="alert">{error}</p>}
    {desk&&<Sheet close={()=>choose('')}><h2>Bed QR</h2><label>Ward / bed<select value={desk} onChange={e=>choose(e.target.value)}>{beds.map(b=><option key={b}>{b}</option>)}</select></label>
      <ShowCode place="Bed" desk={desk} close={()=>choose('')}/></Sheet>}
  </div>
}
