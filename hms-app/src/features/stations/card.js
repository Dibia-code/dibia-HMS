import {toQR} from 'toqr'

// This fixed sample is deliberately unrelated to any patient or credential.
export const sampleCard='https://dibia-workflow-review.dibia-pilot.pages.dev/demo/care?card=sample-01'
export function readSample(records){
  if(records?.length!==1 || records[0].recordType!=='url')return false
  return new TextDecoder().decode(records[0].data)===sampleCard
}
export function cardSvg(tap,logo){
  const cells=toQR(sampleCard),n=Math.sqrt(cells.length)
  const path=Array.from(cells,(b,i)=>b?'M'+i%n+' '+Math.floor(i/n)+'h1v1h-1z':'').join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="85.6mm" height="53.98mm" viewBox="0 0 856 540">
    <rect width="856" height="540" fill="#081449" rx="32"/>
    <g transform="translate(48 44)">${logo}</g>
    <g fill="#ffffff" font-family="Arial,sans-serif">
      <text x="808" text-anchor="end" y="86" font-size="23" letter-spacing="3">HEALTH CARD</text>
      <text x="50" y="202" font-size="24" fill="#a6d4ec">FICTIONAL SAMPLE</text>
      <text x="48" y="264" font-size="46" font-weight="bold">Chinedu Okeke</text>
      <text x="50" y="318" font-size="30" letter-spacing="3">TEST • 0001</text>
      <path d="M50 393H806" stroke="#41517b" stroke-width="2"/>
      ${tap?'<g fill="none" stroke="white" stroke-width="6" stroke-linecap="round"><path d="M55 451q9 11 0 22M68 444q15 18 0 36M81 437q21 25 0 50M94 430q27 32 0 64"/></g>':''}
      <text x="${tap?134:50}" y="470" font-size="26">${tap?'Tap the reader or scan the QR code':'Scan the QR code at the desk'}</text>
      <text x="806" text-anchor="end" y="470" font-size="21" fill="#b9dbee">DEMO</text>
    </g>
    <svg x="585" y="142" width="222" height="222" viewBox="-4 -4 ${n+8} ${n+8}" shape-rendering="crispEdges">
      <rect x="-4" y="-4" width="${n+8}" height="${n+8}" fill="white"/><path d="${path}"/>
    </svg>
  </svg>`
}
