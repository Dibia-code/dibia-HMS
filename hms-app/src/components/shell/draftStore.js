// Device-local recovery. Non-extractable keys prevent accidental plaintext exports.
// Device security and authenticated workspace access are still required.
const pending = new Map()
const lifetime = 24 * 60 * 60 * 1000
export function draftStore(open, scope) {
  function run(form, fn) {
    const key = JSON.stringify(['intake-v1',scope,form])
    const task = (pending.get(key) || Promise.resolve()).then(async () => fn(await open(),key))
    const done = task.catch(()=>{}).finally(()=>{ if (pending.get(key) === done) pending.delete(key) })
    pending.set(key, done)
    return task
  }
  return {
    read: form => run(form,async (db,key)=>{
      const entry = await db.get('meta',key)
      if (!entry) return null
      if (entry.until <= Date.now()) {
        await db.delete('meta',key)
        return null
      }
      const bytes = await crypto.subtle.decrypt({name:'AES-GCM',iv:entry.iv,additionalData:new TextEncoder().encode(key)},entry.secret,entry.data)
      return JSON.parse(new TextDecoder().decode(bytes))
    }),
    write: (form,value) => run(form,async (db,key)=>{
      if (!value) return db.delete('meta',key)
      const secret = await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt'])
      const iv = crypto.getRandomValues(new Uint8Array(12))
      const data = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:new TextEncoder().encode(key)},secret,new TextEncoder().encode(JSON.stringify(value)))
      await db.put('meta',{key,secret,iv,data,until:Date.now()+lifetime})
    })
  }
}
