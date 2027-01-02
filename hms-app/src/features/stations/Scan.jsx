import {sampleCard} from './card'
import {useEffect,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {parseLink} from './links'
import './stations.css'

export function Sheet({children,close}){
  const ref=useRef()
  useEffect(()=>{const d=ref.current;d.showModal();return ()=>d.close()},[])
  return createPortal(<dialog className="station-sheet" ref={ref} onCancel={close}>
    <button type="button" style={{float:'right'}} onClick={close}>Close</button>
    {children}
  </dialog>,document.body)
}
export function Scanner({onRead,label='Scan QR',acceptCard=false}){
  const [open,set]=useState(false)
  return <><button type="button" className="station-action" onClick={()=>set(true)}>{label}</button>
    {open && <Sheet close={()=>set(false)}><Camera acceptCard={acceptCard} onRead={station=>{set(false);onRead(station)}}/></Sheet>}</>
}
function Camera({onRead,acceptCard}){
  const video=useRef(),callback=useRef(onRead)
  useEffect(()=>{callback.current=onRead})
  const [message,say]=useState('Point the camera at the printed QR code.')
  useEffect(()=>{
    let stream,stop=false,timer
    const el=video.current,canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})
    function end(){stop=true;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop())}
    function hide(){if(document.hidden){end();say('Camera paused. Close and scan again.')}}
    async function start(){
      const fallback=import('jsqr').then(m=>m.default).catch(()=>null)
      stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false})
      if(stop)return end()
      el.srcObject=stream
      await el.play()
      let detector
      try{detector=new window.BarcodeDetector({formats:['qr_code']})}catch{detector=null}
      async function frame(){
        if(stop)return
        let raw
        if(detector){
          try{raw=(await detector.detect(el))[0]?.rawValue}catch{detector=null}
        }
        if(!detector && el.videoWidth){
          const read=await fallback
          if(!read)throw Error()
          const ratio=Math.min(1,800/Math.max(el.videoWidth,el.videoHeight))
          canvas.width=el.videoWidth*ratio;canvas.height=el.videoHeight*ratio
          ctx.drawImage(el,0,0,canvas.width,canvas.height)
          raw=read(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'})?.data
        }
        if(stop)return
        if(raw){
          const station=acceptCard?raw===sampleCard:parseLink(raw,location.origin)
          if(station){end();callback.current(station);return}
          say('Use a QR from this Dibia preview.')
        }
        timer=setTimeout(()=>frame().catch(fail),70)
      }
      await frame()
    }
    function fail(){if(!stop)say('Camera unavailable. Allow camera access or use the usual manual options.');end()}
    start().catch(fail)
    document.addEventListener('visibilitychange',hide)
    return ()=>{end();document.removeEventListener('visibilitychange',hide)}
  },[acceptCard])
  return <><h2>Scan QR</h2><video muted playsInline ref={video} style={{width:'100%',maxHeight:'55vh'}}/><p role="status">{message}</p></>
}
