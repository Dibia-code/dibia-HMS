import {test} from 'node:test'
import assert from 'node:assert/strict'
import {toQR} from 'toqr'
import jsQR from 'jsqr'
import {bedVisit,places,link,parseLink} from '../src/features/stations/links.js'
const origin='https://dibia-workflow-review.dibia-pilot.pages.dev'
test('every station and bed QR survives a real encoder and decoder round trip',()=>{
  for(const place of [...places,'Bed']){
    const desk=place==='Bed'?'West / 12':'1'
    const pixels=toQR(link(origin,place,desk)),size=Math.sqrt(pixels.length),w=(size+8)*5
    const image=new Uint8ClampedArray(w*w*4).fill(255)
    pixels.forEach((dark,i)=>{
      if(!dark)return
      for(let y=0;y<5;y++)for(let x=0;x<5;x++){
        const index=4*((20+5*Math.floor(i/size)+y)*w+20+5*(i%size)+x)
        image.fill(0,index,index+3)
      }
    })
    assert.deepEqual(parseLink(jsQR(image,w,w).data,origin),{place,desk})
  }
})
test('untrusted hosts, additional parameters and invalid codes are rejected',()=>{
  const url=link(origin,'Reception','1')
  for(const value of [url+'&patient=2',url.replace('https://','https://other.'),'javascript:alert(1)',link(origin,'Bad','1')]) assert.equal(parseLink(value,origin),null)
})
test('bed scanning requires a single current inpatient placement',()=>{
  const v={type:'inpatient',admission:{ward:'East',bed:'2'}}
  assert.equal(bedVisit([v,v],'East / 2'),null)
  assert.equal(bedVisit([v],'West / 2'),null)
  assert.equal(bedVisit([{...v,status:'closed'}],'East / 2'),null)
  assert.equal(bedVisit([v],'East / 2'),v)
})
