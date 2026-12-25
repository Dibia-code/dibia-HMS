import {useRef,useState} from 'react'

// Sample marks only. Session storage is scoped to this tab and demo actor.
export function Signature({actor,onChange}) {
 const canvas=useRef(null), stroke=useRef(null)
 const key='dibia.training.mark.'+actor
 const [mark,set]=useState('')
 const [saved,save]=useState(()=>sessionStorage.getItem(key))
 const [error,warn]=useState('')
 function update(value) {
   set(value)
   onChange(value)
   warn('')
 }
 function point(e) {
   const c=canvas.current,b=c.getBoundingClientRect()
   return [(e.clientX-b.left)*c.width/b.width,(e.clientY-b.top)*c.height/b.height]
 }
 function erase(){
   canvas.current.getContext('2d').clearRect(0,0,480,140)
   update('')
 }
 function draw(e){
   if(stroke.current===null || stroke.current!==e.pointerId)return
   const ctx=canvas.current.getContext('2d')
   ctx.lineTo(...point(e))
   ctx.stroke()
 }
 async function upload(e){
   const file=e.target.files[0]
   if(!file)return
   erase()
   if(file.size>1000000 || !['image/png','image/jpeg'].includes(file.type)) return warn('Choose a PNG or JPEG under 1 MB.')
   try {
     const img=await createImageBitmap(file)
     const scale=Math.min(480/img.width,140/img.height)
     const c=canvas.current
     c.getContext('2d').drawImage(img,0,0,img.width*scale,img.height*scale)
     img.close()
     update(c.toDataURL())
   } catch {warn('Unable to read that image.')}
 }
 return <details className="mark-pad">
   <summary>Optional handwritten signature {mark && '· attached'}</summary>
   <p>Training only. Use a fictional mark. Leave blank to sign electronically.</p>
   <canvas ref={canvas} width="480" height="140" aria-label="Draw sample signature"
     style={{width:'100%',maxWidth:400,touchAction:'none',background:'white',border:'1px solid #708e91',borderRadius:8}}
     onPointerDown={e=>{
       stroke.current=e.pointerId
       const c=canvas.current, ctx=c.getContext('2d')
       c.setPointerCapture(e.pointerId)
       ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(...point(e))
     }} onPointerMove={draw} onLostPointerCapture={()=>{stroke.current=null;update(canvas.current.toDataURL())}}/>
   <label>Upload sample signature<input type="file" accept="image/png,image/jpeg" onChange={upload}/></label>
   {error && <p role="alert">{error}</p>}
   {mark && <img alt="Selected signature" width="150" src={mark}/>}
   <div style={{display:'flex',gap:6,flexWrap:'wrap'}}>
   <button type="button" className="btn" onClick={erase}>Clear</button>
   {mark && <button type="button" className="btn" onClick={()=>{sessionStorage.setItem(key,mark);save(mark)}}>Save for this tab</button>}
   {saved && <><button type="button" className="btn" onClick={()=>{erase();update(saved)}}>Use saved signature</button>
   <button type="button" className="btn" onClick={()=>{sessionStorage.removeItem(key);save(null);erase()}}>Forget signature</button></>}
   </div>
 </details>
}
