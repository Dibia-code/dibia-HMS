import { createHash } from 'node:crypto'
// Only the London project approved by the owner. This fingerprint is not a credential.
const londonFingerprint = 'd8dbab152ac0f236baa803aedeea100963fbf458d6f5a4217519c8b9358815cc'
export function validateStaging(env) {
  const expected = env.STAGING_PROJECT_REF
  if (createHash('sha256').update(String(expected)).digest('hex') !== londonFingerprint) throw Error('Unapproved project')
  validateEndpoints(env, expected)
}

export function validateEndpoints(env, expected) {
  if (!/^[a-z0-9]{20}$/.test(expected) || env.STAGING_PROJECT_REF !== expected ||
      env.SUPABASE_URL !== 'https://' + expected + '.supabase.co') throw Error('Staging project mismatch')
  const db = new URL(env.DATABASE_URL)
  const direct = db.hostname === 'db.'+expected+'.supabase.co' && db.username === 'postgres'
  const pooler = /^aws-\d+-eu-west-2\.pooler\.supabase\.com$/.test(db.hostname) && db.username === 'postgres.'+expected
  if (!['postgres:','postgresql:'].includes(db.protocol) || (!direct && !pooler) ||
      db.search || db.hash || db.pathname !== '/postgres') throw Error('Staging database mismatch')
}

export function isTrainingUser(profile) {
  return profile?.tenantId === 'dibia_training_v1' && /^[a-z_]+@staff\.example\.com$/.test(profile.email)
}
export function trainingPath(path) {
  const route=path.toLowerCase().replace(/\/+$/, '')
  if (route.startsWith('/auth/')) return ['/auth/login','/auth/refresh','/auth/logout'].includes(route)
  return !/^\/(platform|staff|devices|feedback|messages|support|products\/image)(\/|$)/.test(route)
}
