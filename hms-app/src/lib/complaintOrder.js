// Conservative preview only. Keep each original line, including its wording.
const minutes={minute:1,hour:60,day:1440,week:10080}
function onset(line){
 const parts=[...line.matchAll(/\b(?:for\s+)?(\d+)\s*(minute|hour|day|week)s?\b/gi)]
 if(parts.length!==1 || !/\d+\s*(minute|hour|day|week)s?(?:\s+ago)?[.!]?$/i.test(line) ||
    /\b(?:every|lasts?|lasting|after|before|since|twice|per|intermittent|months?|years?)\b|\d\s*[-./–]\s*\d/i.test(line))return null
 const [,n,unit]=parts[0]
 const duration=Number(n)*minutes[unit.toLowerCase()]
 return Number.isSafeInteger(duration)&&duration>0 ? duration : null
}
export function complaintOrder(text=''){
 const rows=text.trim().split(/[;\n]+/).map(s=>s.trim()).filter(Boolean).map(line=>({line,time:onset(line)}))
 if(rows.length<2||rows.some(r=>r.time===null))return null
 if(rows.every((row,i)=>!i||row.time<=rows[i-1].time))return null
 return rows.sort((a,b)=>b.time-a.time).map(r=>r.line).join('\n')
}
