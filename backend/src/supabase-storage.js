import { createClient } from '@supabase/supabase-js'
import crypto from 'node:crypto'

let client

function storageClient() {
  const url = String(process.env.SUPABASE_URL || '').trim()
  const secretKey = String(process.env.SUPABASE_SECRET_KEY || '').trim()
  if (!url || !secretKey) throw new Error('Supabase Storage is not configured')
  client ||= createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false } })
  return client
}

export async function uploadProductImage(hospitalId, image) {
  const bucket = 'product-images'
  const path = `${hospitalId}/${crypto.randomUUID()}.jpg`
  const storage = storageClient().storage.from(bucket)
  const { error } = await storage.upload(path, image, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false })
  if (error) throw error
  const { data } = storage.getPublicUrl(path)
  return { imageUrl: data.publicUrl }
}

// Caller must authorize the patient record before providing its canonical IDs.
// No caller-controlled bucket, filename or public URL fallback.
export async function storePatientFile({ hospitalId, patientId, kind, bytes, type }, storage = storageClient().storage) {
  const bucket = 'patient-files'
  if (![hospitalId, patientId].every(id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(id)) ||
      !['lab', 'scan', 'document', 'photo'].includes(kind)) throw new Error('Invalid attachment scope')
  const signatures = {'image/jpeg':[255,216,255], 'image/png':[137,80,78,71,13,10,26,10], 'application/pdf':[37,80,68,70,45]}
  if (!Buffer.isBuffer(bytes) || bytes.length > 10485760 ||
      !Object.hasOwn(signatures,type) || !signatures[type].every((v,i)=>bytes[i]===v)) throw new Error('Invalid attachment')
  const info = await storage.getBucket(bucket)
  if (info.error || info.data?.public !== false) throw new Error('Patient storage must be private')
  const path = [hospitalId,patientId,kind,crypto.randomUUID()].join('/')
  const files = storage.from(bucket)
  const upload = await files.upload(path, bytes, {contentType:type, cacheControl:'0', upsert:false})
  if (upload.error) throw new Error('Attachment upload failed')
  const link = await files.createSignedUrl(path,60)
  if (link.error || !link.data?.signedUrl) throw new Error('Attachment unavailable')
  return link.data.signedUrl
}

export async function readExportFile(bucket, name) {
  const { data, error } = await storageClient().storage.from(bucket).download(name)
  if (error || !data) throw Error('Archive attachment unavailable')
  return Buffer.from(await data.arrayBuffer())
}

// The digest makes interrupted retries idempotent for the same patient.
// Original filenames can contain patient names and must never enter storage paths.
export async function storeLegacyScan(hospital,patient,bytes,type,storage=storageClient().storage) {
  const kinds = {'image/jpeg':['jpg',[255,216,255]],'image/png':['png',[137,80,78,71,13,10,26,10]],'application/pdf':['pdf',[37,80,68,70,45]]}
  if (![hospital,patient].every(id=>/^[A-Za-z0-9_-]{1,100}$/.test(id)) ||
      !Object.hasOwn(kinds,type) || !Buffer.isBuffer(bytes) || bytes.length>10485760 ||
      !kinds[type][1].every((byte,i)=>bytes[i]===byte)) throw Error('Invalid scan')
  const bucket='patient-files'
  const info=await storage.getBucket(bucket)
  if(info.error || info.data?.public!==false) throw Error('Private storage required')
  const file=crypto.createHash('sha256').update(bytes).digest('hex')+'.'+kinds[type][0]
  const path=[hospital,patient,'scan',file].join('/')
  const result=await storage.from(bucket).upload(path,bytes,{contentType:type,cacheControl:'0',upsert:false})
  if(result.error && result.error.error!=='Duplicate' && result.error.code!=='Duplicate') throw Error('Upload unavailable')
  return {file,duplicate:!!result.error}
}
