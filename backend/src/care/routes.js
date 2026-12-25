import { randomUUID, randomBytes, createHash } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { listDomainRecords } from '../supabase-store.js'
import { hospitalConfig } from '../hospital.js'
import { careSummary } from './summary.js'

const digest = (code) => createHash('sha256').update(String(code)).digest('hex')
function check(ok) {
  if (!ok) throw Object.assign(new Error('Care request unavailable'), { careDenied: true })
}
const active = 'revoked_at is null and (expires_at is null or expires_at>now())'
// Recheck the current chart before showing even the facility name to a member.
const eligible = `t.status='active' and not p.is_deleted
 and (p.attributes->>'identityPending') is distinct from 'true'
 and p.date_of_birth <= current_date
 and ((l.kind='self' and p.date_of_birth+interval '18 years'<=current_date)
 or (l.kind='guardian' and l.expires_at is not null
 and l.expires_at<=p.date_of_birth+interval '18 years'))`
async function audit(db, actor, id, event) {
  await db.query('insert into public.care_history(actor,link_id,event) values ($1,$2,$3)', [
    actor,
    id,
    event,
  ])
}

// The authenticated client presents a temporary pairing code to Reception.
// Staff cannot choose the target account by entering a telephone or Dibia number.
export async function reviewLink(db, staff, input) {
  const { tenantId, sub, branchId } = staff
  const { patientId, code, evidence, kind } = input
  check(
    typeof patientId === 'string' &&
      patientId.length > 0 &&
      patientId.length <= 256 &&
      branchId &&
      input.verified === true &&
      typeof evidence === 'string' &&
      /^[\w/-]{3,100}$/.test(evidence),
  )
  const patient = (
    await db.query(
      `select id, date_of_birth, date_of_birth + interval '18 years' <= current_date as adult,
 attributes->>'identityPending' as unresolved from public.patients where hospital_id=$1 and id=$2
 and branch_id=$3 and not is_deleted for share`,
      [tenantId, patientId, branchId],
    )
  ).rows[0]
  check(patient)
  if (input.withdraw === true) {
    const r = await db.query(
      `update public.care_links set revoked_at=now() where id=$1 and hospital_id=$2 and patient_id=$3 and revoked_at is null returning id`,
      [input.id, tenantId, patientId],
    )
    check(r.rowCount)
    await audit(db, sub, input.id, 'facility-withdraw')
    return { withdrawn: true }
  }
  check(
    typeof code === 'string' &&
      /^[a-f0-9]{24}$/.test(code) &&
      ['self', 'guardian'].includes(kind) &&
      patient.unresolved !== 'true' &&
      (kind !== 'self' || patient.adult === true),
  )
  const expiry = kind === 'guardian' ? new Date(input.expires) : null
  if (expiry)
    check(
      input.authorityVerified === true && expiry > Date.now() && expiry - Date.now() <= 90 * 86400000,
    )
  const r = await db.query(
    `update public.care_links set hospital_id=$1,patient_id=$2,code_hash=null,approved_by=$3,
 approved_at=now(),evidence_ref=$4,expires_at=$5 where code_hash=$6 and kind=$7 and claim_until>now()
 and revoked_at is null and approved_at is null and ($7='self' or $5::timestamptz<=($8::date+interval '18 years'))
 returning id`,
    [tenantId, patientId, sub, evidence, expiry, digest(code), kind, patient.date_of_birth],
  )
  check(r.rowCount)
  await audit(db, sub, r.rows[0].id, 'identity-reviewed')
  return { id: r.rows[0].id }
}

export async function personal(db, subject, input) {
  const { op, id } = input
  if (['accept', 'home', 'withdraw'].includes(op))
    check(typeof id === 'string' && /^[a-f0-9-]{36}$/.test(id))
  if (op === 'register') {
    check(typeof input.name === 'string' && input.name.trim().length >= 2 && input.name.length <= 100)
    await db.query(
      'insert into public.care_members(subject,number,display_name) values($1,$2,$3) on conflict(subject) do nothing',
      [subject, 'DBA-' + randomBytes(8).toString('hex').toUpperCase(), input.name.trim()],
    )
  }
  const member = (
    await db.query('select number,display_name from public.care_members where subject=$1', [subject])
  ).rows[0]
  check(member)
  if (op === 'pair') {
    check(['self', 'guardian'].includes(input.kind))
    // Serialize requests per member in the route transaction.
    await db.query('select subject from public.care_members where subject=$1 for update', [subject])
    const recent = await db.query(
      'select count(*) as total from public.care_links where subject=$1 and claim_until>now()',
      [subject],
    )
    check(Number(recent.rows[0].total) < 5)
    const code = randomBytes(12).toString('hex'),
      link = randomUUID()
    await db.query(
      `insert into public.care_links(id,subject,code_hash,claim_until,kind) values($1,$2,$3,now()+interval '10 minutes',$4)`,
      [link, subject, digest(code), input.kind],
    )
    await audit(db, subject, link, 'requested')
    return { code, id: link }
  }
  if (op === 'withdraw') {
    const result = await db.query(
      'update public.care_links set revoked_at=now(),code_hash=null where subject=$1 and id=$2 and revoked_at is null',
      [subject, id],
    )
    check(result.rowCount)
    await audit(db, subject, id, 'withdrawn')
    return { withdrawn: true }
  }
  if (op === 'accept') {
    check(input.consent === true)
    const r = await db.query(
      `update public.care_links as l set accepted_at=now() where subject=$1 and id=$2 and approved_at is not null and accepted_at is null and claim_until>now() and ${active}
 and exists (select 1 from public.patients p join public.tenants t on t.id=p.hospital_id
 where p.id=l.patient_id and p.hospital_id=l.hospital_id and ${eligible} for share of p,t)`,
      [subject, id],
    )
    check(r.rowCount)
    await audit(db, subject, id, 'accepted')
    return { accepted: true }
  }
  if (op === 'account' || op === 'register') {
    const links = await db.query(
      `select l.id,l.kind,t.name facility,l.accepted_at,l.expires_at from public.care_links l
 join public.tenants t on t.id=l.hospital_id join public.patients p on p.hospital_id=l.hospital_id and p.id=l.patient_id
 where ${eligible} and l.subject=$1 and ${active} and (accepted_at is not null or claim_until>now())`,
      [subject],
    )
    return { ...member, links: links.rows }
  }
  check(op === 'home')
  const link = (
    await db.query(
      `select l.* from public.care_links l join public.tenants t on t.id=l.hospital_id and t.status='active'
 join public.patients p on p.hospital_id=l.hospital_id and p.id=l.patient_id and not p.is_deleted
 where l.subject=$1 and l.id=$2 and accepted_at is not null and ${active}
 and ${eligible} for share of l,p,t`,
      [subject, id],
    )
  ).rows[0]
  check(link)
  const { hospital_id: h, patient_id: patientId, kind } = link
  const read = (entity) => listDomainRecords(h, entity, { patientId }, db)
  const visits = await read('visits')
  const payments = kind === 'self' ? await read('payments') : []
  const [hospital] = await listDomainRecords(h, 'hospitals', {}, db)
  const [settings] = await listDomainRecords(h, 'settings', {}, db)
  await audit(db, subject, id, 'summary-read')
  return careSummary(h, patientId, visits, payments, hospitalConfig(hospital, settings?.value), kind)
}

export function registerCare(
  app,
  { auth, requireRole, requirePermission, transaction, rateLimit, asyncRoute },
) {
  const { CARE_PUBLIC_KEY: key, CARE_ISSUER: issuer } = process.env
  if (!key || !issuer || process.env.CARE_ENABLED !== 'true') return
  const handle = (fn) =>
    asyncRoute(async (req, res) => {
      res.set('Cache-Control', 'private, no-store')
      try {
        res.json(await transaction((db) => fn(db, req)))
      } catch (err) {
        if (err.careDenied || ['23505', '22P02'].includes(err.code))
          return res.status(403).json({ message: 'Care request unavailable' })
        throw err
      }
    })
  app.post(
    '/care/reception',
    auth,
    rateLimit,
    requireRole('receptionist', 'facility_admin'),
    requirePermission('patients.manage'),
    handle((db, r) => reviewLink(db, r.auth, r.body || {})),
  )
  app.post(
    '/care/me',
    rateLimit,
    (req, res, next) => {
      try {
        const header = req.get('authorization') || ''
        check(header.startsWith('Bearer ') && header.length <= 8192)
        const user = jwt.verify(header.slice(7), key.replaceAll('\\n', '\n'), {
          issuer,
          audience: 'dibia-personal',
          algorithms: ['RS256'],
          maxAge: '5m',
        })
        check(
          typeof user.sub === 'string' &&
            user.sub.trim().length > 0 &&
            user.sub.length <= 255 &&
            Number.isSafeInteger(user.iat) &&
            user.iat <= Math.floor(Date.now() / 1000) &&
            Number.isSafeInteger(user.exp) &&
            user.exp > user.iat &&
            user.exp &&
            user.contact_verified === true &&
            user.workspace === 'personal',
        )
        req.careSubject = user.sub
      } catch {
        return res.sendStatus(401)
      }
      return next()
    },
    handle((db, r) => personal(db, r.careSubject, r.body || {})),
  )
}
