export const places = ['Facility','Reception','Consultation','Emergency','Laboratory','Pharmacy','Imaging','Cashier','Ward','Nursing','Theatre','Diagnostics']
export function link(origin,place,desk){
  return origin+'/demo/care?station='+encodeURIComponent(place)+'&desk='+encodeURIComponent(desk)
}
export function parseLink(value,origin){
  try {
    const u=new URL(value)
    const place=u.searchParams.get('station'),desk=u.searchParams.get('desk')
    if(u.origin===origin && u.pathname==='/demo/care' && (places.includes(place)||place==='Bed') &&
      desk && /^[\p{L}\p{N} ._/-]{1,60}$/u.test(desk) && value===link(origin,place,desk)) return {place,desk}
  } catch { /* A non-Dibia QR is never followed. */ }
  return null
}
export function bedName(v){
  const a=v.admission
  return a?.ward && a?.bed ? a.ward+' / '+a.bed : ''
}
export function bedVisit(rows,desk){
  const matches=rows.filter(v=>v.status!=='closed' && v.type==='inpatient' && bedName(v)===desk)
  return matches.length===1?matches[0]:null
}
