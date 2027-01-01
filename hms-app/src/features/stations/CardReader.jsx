import {useEffect,useRef,useState} from 'react'
import {Sheet,Scanner} from './Scan'
import {readSample,cardSvg} from './card'
import logo from '../care/dibia-white.svg?raw'

function Reader(){
  const supported=window.isSecureContext && 'NDEFReader' in window
  const [tap,setTap]=useState(false)
  const [message,say]=useState('')
  const request=useRef(null)
  const fallback='Could not read the card. Check NFC in phone settings, scan the printed QR or search by name at Reception.'
  function cancel(){
    request.current?.abort()
    request.current=null
  }
  useEffect(()=>{
    function hide(){if(document.hidden){cancel();say('Reader paused. Try again or scan the QR code.')}}
    document.addEventListener('visibilitychange',hide)
    return ()=>{cancel();document.removeEventListener('visibilitychange',hide)}
  },[])
  function result(){cancel();say('Sample card · Chinedu Okeke · TEST 0001. Verify identity before proceeding. No records opened.')}
  async function start(){
    cancel()
    const controller=new AbortController()
    request.current=controller
    const {signal}=controller
    const fail=()=>{if(!signal.aborted){cancel();say(fallback)}}
    const timer=setTimeout(fail,20000)
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
    try{
      const reader=new window.NDEFReader()
      reader.addEventListener('readingerror',fail,{signal})
      reader.addEventListener('reading',event=>readSample(event.message.records)?result():fail(),{signal})
      say('Allow reader access if prompted.')
      await reader.scan({signal})
      if(!signal.aborted)say('Hold the contactless card against the back of this phone, near the top. Keep it still.')
    }catch{fail()}
  }
  const image='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(cardSvg(tap,logo))
  return <>
    <h2>Read a card</h2>
    <p>Training only. Use the sample below.</p>
    <div className="station-card" onClickCapture={cancel}>
      <Scanner label="Scan card QR" acceptCard onRead={result}/>
      {supported&&<button onClick={start}>Tap card</button>}
    </div>
    <p>{supported?'Tap works with a contactless card and NFC enabled. Both cards work with the camera.':'This browser cannot read contactless cards here. Scan the QR on either card or use patient search.'}</p>
    <p role="status">{message}</p>
    <label>Sample design<select value={tap?'tap':'qr'} onChange={e=>setTap(e.target.value==='tap')}>
      <option value="qr">Printed QR</option><option value="tap">Contactless + printed QR</option>
    </select></label>
    <img src={image} width="100%" alt="Fictional Dibia card with printed QR"/>
    <a href={image} download={tap?'Dibia-contactless-sample.svg':'Dibia-QR-sample.svg'}>Download sample</a>
    {tap&&<p>Printing gives you the QR only. To test tapping, use a test NFC tag containing one URL record matching the QR.</p>}
  </>
}
export function CardReader(){
  const [open,set]=useState(false)
  return <><button type="button" className="station-action" onClick={()=>set(true)}>Read card</button>
    {open&&<Sheet close={()=>set(false)}><Reader/></Sheet>}</>
}
