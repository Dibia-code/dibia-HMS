export function groupFiles(files) {
  const groups=new Map()
  for(const file of files) {
    const parts=(file.webkitRelativePath || file.name).split('/')
    const folder=parts.slice(0,-1).join('/')
    const stem=file.name.replace(/\.[^.]+$/,'')
    const embedded=stem.match(/DBA-[A-Z0-9]{4}-[A-Z0-9]{4}/i)?.[0]?.toUpperCase()
    const code=embedded || (parts.length>1 ? parts.at(-2) : stem)
    const key=JSON.stringify([folder,code])
    if(!groups.has(key))groups.set(key,{key,code,files:[]})
    groups.get(key).files.push(file)
  }
  return Array.from(groups.values())
}

export function uniqueMatch(patients,code){
  if(!code.trim())return null
  const hits=patients.filter(p=>[p.dibiaId,p.importSource,...(p.legacy||[]).map(e=>e.sourceId)].includes(code.trim()))
  return hits.length===1 ? hits[0] : null
}
