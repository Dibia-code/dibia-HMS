// Pin the staging project independently of the service's connection variables.
// Provisioning replaces this empty value only after staging ownership is verified.
const pinnedProject = ''
export function validateStaging(env, expected = pinnedProject) {
  if (!/^[a-z0-9]{20}$/.test(expected) || env.STAGING_PROJECT_REF !== expected ||
      env.SUPABASE_URL !== 'https://' + expected + '.supabase.co') throw Error('Staging project mismatch')
  const db = new URL(env.DATABASE_URL)
  const direct = db.hostname === 'db.'+expected+'.supabase.co' && db.username === 'postgres'
  const pooler = /^aws-\d+-eu-west-2\.pooler\.supabase\.com$/.test(db.hostname) && db.username === 'postgres.'+expected
  if (!['postgres:','postgresql:'].includes(db.protocol) || (!direct && !pooler) ||
      db.search || db.hash || db.pathname !== '/postgres') throw Error('Staging database mismatch')
}
