// Only an interactive server login can enrol a profile. No bearer or refresh
// tokens are part of the encrypted profile. Serialise attempts across tabs.
const encode = text => new TextEncoder().encode(text)
const lifetime = 8 * 60 * 60 * 1000
export const eligible = user => user.branchId && !user.mustChangePassword &&
  user.roles.length === 1 && user.roles[0] === 'receptionist' && !user.permGrants.length
const valid = row => row && row.created <= Date.now() && row.created + lifetime > Date.now()
const error = () => Error('PIN unavailable or incorrect. Sign in online to reset it.')
async function keyFor(row, pin, credential) {
  const secret = await crypto.subtle.sign('HMAC', row.keyMaterial, encode(JSON.stringify([credential,pin])))
  const base = await crypto.subtle.importKey('raw',secret,'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:row.salt,iterations:600000,hash:'SHA-256'},
    base,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}
function params(row) {
  return {name:'AES-GCM',iv:row.iv,additionalData:encode(JSON.stringify([row.key,row.created,row.deviceId]))}
}
export async function enrol(db,user,deviceId,credential,pin) {
  if(!eligible(user)||!deviceId||!credential||!/^\d{6}$/.test(pin))throw error()
  const row={key:'desk:'+user.userId,deviceId,created:Date.now(),name:user.name,attempts:0,
    iv:crypto.getRandomValues(new Uint8Array(12)),salt:crypto.getRandomValues(new Uint8Array(16)),
    keyMaterial:await crypto.subtle.generateKey({name:'HMAC',hash:'SHA-256'},false,['sign'])}
  row.data=await crypto.subtle.encrypt(params(row),await keyFor(row,pin,credential),encode(JSON.stringify(user)))
  await db.put('meta',row)
}
export async function desks(db) {
  return (await db.getAll('meta',IDBKeyRange.bound('desk:','desk;'))).filter(valid)
    .map(({key,name,deviceId})=>({key,name,deviceId}))
}
export async function unlock(db,key,pin,credentialFor) {
  if(!key.startsWith('desk:')||!/^\d{6}$/.test(pin))throw error()
  const row=await db.get('meta',key)
  if(!valid(row)||row.attempts>=5)throw error()
  const credential=credentialFor(row.deviceId)
  if(!credential)throw error()
  row.attempts++
  await db.put('meta',row)
  try {
    const data=await crypto.subtle.decrypt(params(row),await keyFor(row,pin,credential),row.data)
    const user=JSON.parse(new TextDecoder().decode(data))
    if(!valid(row)||!eligible(user)||key!=='desk:'+user.userId)throw error()
    row.attempts=0
    await db.put('meta',row)
    return {...user,offlineUntil:row.created+lifetime}
  } catch {
    if(row.attempts>=5)await db.delete('meta',key)
    throw error()
  }
}
