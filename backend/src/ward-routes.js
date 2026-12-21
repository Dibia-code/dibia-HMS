import {permits} from './shared/doctor-level.js'
import {ageYears} from './vital-safety.js'
import { checkRound } from './interactions.js'
import { randomUUID } from 'node:crypto'
import { query, transaction } from './supabase-store.js'
import { assignedWard, nursingRoster, chartEvent, isAdmission, isCurrentAdmission, wardAccess, wardChart } from './ward-chart.js'

const admins = ['facility_admin', 'ceo_owner', 'super_admin']
const enabled = (name, hospital) => (process.env[name] || '').split(',').map((id) => id.trim()).includes(hospital)
const decodeVisit = (row) => ({
  ...row.attributes, age:ageYears(row.demographics), pregnant:row.demographics?.pregnant || row.attributes?.pregnant || row.attributes?.admission?.pregnant, id: row.id, patientId: row.patient_id, branchId: row.branch_id,
  patientName: row.patient_name || row.attributes.patientName, dibiaId: row.dibia_id || row.attributes.dibiaId,
  clinicianId: row.clinician_id, status: row.status, allergies: row.allergies, deleted: row.is_deleted,
})

async function actorAndRoster(db, auth) {
  const result = await db.query(`
    select p.id, p.name, p.branch_id, p.perm_grants, p.perm_denies,
      coalesce((select array_agg(pr.role order by pr.role) from public.profile_roles pr
        where pr.user_id=p.id and pr.hospital_id=p.hospital_id), p.roles) as roles,
      array(select s.id from public.staff s
        where s.hospital_id=p.hospital_id and s.auth_user_id=p.id
        and s.active and not s.is_deleted and s.branch_id=p.branch_id) as staff_ids,
      c.expires_at
    from public.profiles p
    left join public.ward_credentials c on c.hospital_id=p.hospital_id and c.staff_id=p.id
    where p.hospital_id=$1 and p.branch_id=$2 and p.active
  `, [auth.tenantId, auth.branchId])
  const profile = result.rows.find((row) => row.id === auth.sub)
  if (!profile?.staff_ids.length) return null
  const now = Date.now()
  const settings = await db.query('select value from public.hospital_settings where hospital_id=$1', [auth.tenantId])
  const policy = settings.rows[0]?.value?.wardCover === 'no_rn' ? 'no_rn' : 'rn_only'
  const staff = result.rows.filter((row) => (row.roles.includes('nurse') || row.roles.includes('doctor')) &&
    row.staff_ids.length && !row.perm_denies?.includes('clinical.workspace'))
    .map((row) => ({ ...row, verified: row.roles.includes('nurse') && Date.parse(row.expires_at) > now }))
  const doctorAllowed=permits(settings.rows[0]?.value?.doctorPolicy,auth.sub,'order')
  const actor = {
    id: profile.id, name: profile.name, staffIds: profile.staff_ids, branchId: profile.branch_id,
    doctorAllowed,
    roles: profile.perm_denies?.includes('clinical.workspace') ? profile.roles.filter((role) => role !== 'doctor') : profile.roles,
    desk: profile.perm_grants?.includes('ward.support') && !profile.perm_denies?.includes('ward.support'),
    manager: profile.roles.some((role) => admins.includes(role)) && !profile.perm_denies?.includes('ward.manage'),
  }
  const coverKinds = nursingRoster(staff, policy)
  const eligibleIds = new Set(coverKinds.keys())
  return { wards: Object.values(settings.rows[0]?.value?.wards || {}), actor, eligibleIds, coverKinds, staff: staff.filter((row) => coverKinds.has(row.id) || row.roles.includes('nurse')), now, policy }
}

export function registerWardRoutes(app, auth, asyncRoute) {
  const configured = asyncRoute(async (req, res, next) => {
    if (!enabled('WARD_ENABLED_TENANTS', req.auth.tenantId)) return res.status(403).json({ message: 'The ward workspace is awaiting facility setup and approval.' })
    if (!req.auth.branchId) return res.status(403).json({ message: 'A staff branch assignment is required.' })
    const inpatient = await query(`
      select 1 from public.tenant_modules m join public.module_entitlements e
        on e.hospital_id=m.hospital_id and e.module_code=m.module_code
      where m.hospital_id=$1 and m.module_code='inpatient' and m.status='enabled'
        and e.status='entitled' and e.source='manual-payment-or-pro-override'
    `, [req.auth.tenantId])
    if (!inpatient.rowCount) return res.status(403).json({ message: 'Inpatient workspace access is required.' })
    next()
  })
  const reconcileSupply = (req) => enabled('WARD_PATIENT_SUPPLY_TENANTS', req.auth.tenantId)
  const medication = (req) => enabled('WARD_MEDICATION_TENANTS', req.auth.tenantId)

  app.get('/ward', auth, configured, asyncRoute(async (req, res) => {
    const scope = await actorAndRoster({ query }, req.auth)
    if (!scope) return res.status(403).json({ message: 'An active staff account is required.' })
    const { actor, staff, eligibleIds, now } = scope
    const visitId = typeof req.query.visit === 'string' ? req.query.visit : null
    // A single SQL snapshot keeps event history, placement and patient identity consistent.
    const result = await query(`
      select v.*, p.attributes as demographics, p.dibia_id, p.attributes->>'allergies' as allergies,
        coalesce(nullif(trim(concat_ws(' ',p.first_name,p.last_name)),''), p.attributes->>'fullName') as patient_name,
        coalesce(jsonb_agg(e.event order by e.sequence) filter (where e.event_id is not null), '[]') as events
      from public.visits v
      join public.patients p on p.hospital_id=v.hospital_id and p.id=v.patient_id and not p.is_deleted
      left join public.ward_events e on e.hospital_id=v.hospital_id and e.visit_id=v.id
      where v.hospital_id=$1 and v.branch_id=$2 and not v.is_deleted
        and v.attributes->>'type'='inpatient'
        and (($3::text is null and v.status <> 'closed') or v.id=$3)
      group by v.id, p.id
      order by v.opened_at desc
    `, [req.auth.tenantId, actor.branchId, visitId])
    const charts = result.rows.flatMap((row) => {
      const visit = decodeVisit(row)
      if (!isAdmission(visit) || (!visitId && !isCurrentAdmission(visit))) return []
      const access = wardAccess({ ...assignedWard(scope, visit), events: row.events })
      if (visitId ? !access.doctor : !(access.nurse || access.incoming || access.desk || access.manager || access.canTakeDuty)) return []
      return [wardChart(visit, row.events, access)]
    })
    res.json({ charts, medicationEnabled: medication(req), patientSupplyEnabled: reconcileSupply(req),
      serverTime: new Date(now).toISOString(),
      eligible: (actor.manager || charts.some(({ access }) => access.nurse)) ? staff
        .filter((person) => actor.manager || eligibleIds.has(person.id))
        .map((person) => ({ id: person.id, name: person.name, verified: eligibleIds.has(person.id),
          coverKind: scope.coverKinds.get(person.id) || null })) : [],
      wardCover: scope.policy,
      manager: actor.manager,
    })
  }))

  app.post('/ward/credentials/:staffId', auth, configured, asyncRoute(async (req, res) => {
    const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : ''
    const expiry = Date.parse(req.body?.expiresAt)
    if (!reference || reference.length > 200 || !Number.isFinite(expiry)) return res.status(400).json({ message: 'Enter verification evidence and licence expiry.' })
    const result = await transaction(async (db) => {
      const scope = await actorAndRoster(db, req.auth)
      if (!scope?.actor.manager || !scope.staff.some((person) => person.id === req.params.staffId && person.roles.includes('nurse'))) return false
      await db.query(`
        insert into public.ward_credentials (hospital_id,staff_id,verified_by,expires_at,reference)
        values ($1,$2,$3,$4,$5)
        on conflict (hospital_id,staff_id) do update set verified_by=excluded.verified_by,
          verified_at=now(), expires_at=excluded.expires_at, reference=excluded.reference
      `, [req.auth.tenantId, req.params.staffId, req.auth.sub, new Date(expiry), reference])
      await db.query(`
        insert into public.audit_logs (id,hospital_id,actor_id,action,entity,record_id,metadata)
        values ($5,$1,$2,'ward.credential_checked','ward_credentials',$3,$4)
      `, [req.auth.tenantId, req.auth.sub, req.params.staffId, JSON.stringify({ expiresAt: new Date(expiry), reference }), randomUUID()])
      return true
    })
    if (!result) return res.status(403).json({ message: 'Ward administration and a branch nursing account are required.' })
    res.json({ ok: true })
  }))

  app.post('/ward/:visitId/events', auth, configured, asyncRoute(async (req, res) => {
    if (!req.body || Array.isArray(req.body)) return res.status(400).json({ message: 'Invalid chart request.' })
    try {
      await transaction(async (db) => {
        const result = await db.query(`
          select * from public.visits where hospital_id=$1 and id=$2 and branch_id=$3 and not is_deleted for update
        `, [req.auth.tenantId, req.params.visitId, req.auth.branchId])
        const scope = await actorAndRoster(db, req.auth)
        const row = result.rows[0]
        if (!isAdmission(row && decodeVisit(row)) || !scope) throw Object.assign(new Error('Ward admission is unavailable.'), { status: 404 })
        const visit = decodeVisit(row)
        if (['observation','partograph'].includes(req.body.kind)) {
          const patient=await db.query('select attributes from public.patients where hospital_id=$1 and id=$2 and not is_deleted',[req.auth.tenantId,visit.patientId])
          visit.pregnant=visit.pregnant || patient.rows[0]?.attributes?.pregnant
          visit.age=ageYears(patient.rows[0]?.attributes)
        }
        const history = await db.query(`
          select event from public.ward_events where hospital_id=$1 and visit_id=$2 order by sequence
        `, [req.auth.tenantId, visit.id])
        const events = history.rows.map(({ event }) => event)
        if (['order','order-state'].includes(req.body.kind) && !scope.actor.doctorAllowed) throw Object.assign(new Error('Qualified doctor review required.'),{status:403})
        if (req.body.kind === 'order' && req.body.source === 'patient' && !reconcileSupply(req)) throw Object.assign(new Error('Patient-brought supply requires facility approval.'), { status: 403 })
        const event = chartEvent({ ...assignedWard(scope, visit), request: req.body, visit, events, medicationEnabled: medication(req) })
        if (events.includes(event)) return
        if (event.kind==='order' || event.kind==='administration') {
          const patient = await db.query('select attributes from public.patients where hospital_id=$1 and id=$2 and not is_deleted for share',[req.auth.tenantId,visit.patientId])
          if (!patient.rowCount) throw Object.assign(Error('Patient unavailable'),{status:409})
          checkRound(patient.rows[0].attributes,event,events)
        }
        await db.query(`
          insert into public.ward_events (hospital_id,visit_id,patient_id,event_id,occurrence,event)
          values ($1,$2,$3,$4,$5,$6)
        `, [req.auth.tenantId, visit.id, visit.patientId, event.id, event.occurrence || null, JSON.stringify(event)])
      })
      res.json({ ok: true })
    } catch (error) {
      if ([400, 403, 404, 409].includes(error.status)) return res.status(error.status).json({ message: error.message })
      throw error
    }
  }))
}
