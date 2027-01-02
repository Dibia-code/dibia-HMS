import {toQR} from 'toqr'
import {link,parseLink} from './links.js'

export function signSvg(origin,place,desk,logo){
  const url=link(origin,place,desk)
  if(!parseLink(url,origin))return ''
  const pixels=toQR(url),n=Math.sqrt(pixels.length)
  const path=Array.from(pixels,(p,i)=>p?'M'+(i%n)+' '+Math.floor(i/n)+'h1v1h-1z':'').join('')
  const bed=place==='Bed', emergency=place==='Emergency'
  const heading=bed?'Staff only':emergency?'Get help immediately':'Scan to check in'
  const sub=bed?'Use Scan bed in Ward rounds or Nursing.':emergency?'Alert staff now or call 112. Do not wait to scan.':'Point your phone camera here and open the link.'
  const tip=bed?'Check the patient’s identity before providing care.':emergency?'A companion can practise requesting help.':'No smartphone? A staff member can help you.'
  const title=place+' '+desk
  const size=Math.min(77,Math.floor(960/title.length))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 1050 1485" font-family="Arial, sans-serif">
  <title>Dibia · ${title} · Fictional demo</title>
  <rect width="1050" height="1485" fill="white"/>
  <rect x="35" y="35" width="980" height="1415" rx="48" fill="white" stroke="#d9e5eb" stroke-width="3"/>
  <path d="M35 83Q35 35 83 35H967Q1015 35 1015 83V325H35Z" fill="#081449"/>
  <g transform="translate(94 88)">${logo}</g>
  <text x="952" y="132" text-anchor="end" fill="white" font-size="32">Demo Hospital</text>
  <text x="94" y="260" fill="white" font-weight="bold" font-size="${size}" ${title.length>14?'textLength="850" lengthAdjust="spacingAndGlyphs"':''}>${title}</text>
  <g text-anchor="middle" fill="#081449">
    <text x="525" y="438" font-size="66" font-weight="bold" fill="${emergency?'#9c2222':'#081449'}">${heading}</text>
    <text x="525" y="501" font-size="34">${sub}</text>
    <g stroke="#0c716e" stroke-width="13" stroke-linecap="round" fill="none">
      <path d="M192 681V615Q192 570 237 570H303M747 570H813Q858 570 858 615V681M858 1125V1191Q858 1236 813 1236H747M303 1236H237Q192 1236 192 1191V1125"/>
    </g>
    <svg x="205" y="583" width="640" height="640" viewBox="-4 -4 ${n+8} ${n+8}" shape-rendering="crispEdges">
      <rect x="-4" y="-4" width="${n+8}" height="${n+8}" fill="white"/><path d="${path}" fill="black"/>
    </svg>
    <text x="525" y="1316" font-size="32">${tip}</text>
    <rect x="106" y="1357" width="838" height="60" rx="30" fill="#e6f4f1"/>
    <text x="525" y="1397" font-size="26" font-weight="bold" fill="#075653">DEMO ONLY  ·  No real check-in or emergency dispatch</text>
  </g></svg>`
}
