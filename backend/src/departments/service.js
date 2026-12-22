import { snapshot } from './archive.js'
import {
  admin,
  clinical,
  checkReview,
  openFor,
  transition,
  requireThat,
} from './core.js'
import { catalog } from './catalog.js'
export async function departmentRequest(
  db,
  auth,
  id,
  req,
  training,
  now = Date.now(),
) {
  const mod = catalog[id]
  const {
    tenantId: h,
    branchId: b,
    sub: user,
    roles = [],
    permDenies = [],
  } = auth
  requireThat(mod && h && b && user, 'Department or facility unavailable')
  const isAdmin =
    roles.includes(admin) && !permDenies.includes('settings.manage')
  const canRead =
    mod.read.some((x) => roles.includes(x)) &&
    !permDenies.includes('department.read') &&
    !(clinical.includes(id) && permDenies.includes('clinical.workspace'))
  requireThat(canRead || isAdmin, 'Department access required')
  const key = [h, b, id]
  await db.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [
    JSON.stringify(key),
  ])
  const result = await db.query(
    'select body from private.department_work where hospital_id=$1 and branch_id=$2 and module=$3 and ref=$4',
    [...key, '@review'],
  )
  let review = result.rows[0]?.body
  const audit = async (action, ref, decision = null) =>
    db.query(
      'insert into private.department_audit(hospital_id,branch_id,module,ref,actor,action,decision) values ($1,$2,$3,$4,$5,$6,$7)',
      [...key, ref, user, action, decision],
    )
  const store = async (ref, version, body) =>
    db.query(
      'insert into private.department_work(hospital_id,branch_id,module,ref,version,body) values ($1,$2,$3,$4,$5,$6) on conflict(hospital_id,branch_id,module,ref) do update set version=excluded.version,body=excluded.body',
      [...key, ref, version, body],
    )
  if (req && ['enable', 'disable'].includes(req.op)) {
    requireThat(
      !training && clinical.includes(id) && isAdmin,
      'Only facility administrators can change this review',
    )
    review = checkReview(req, { roles, id: user }, now)
    await store('@review', 1, review)
    await audit(req.op, '@review', review)
    req = null
  }
  const enabled = openFor(id, review, training)
  const response = {
    enabled,
    training,
    canRead,
    isAdmin,
    review: isAdmin ? review : undefined,
    records: [],
  }
  if (!enabled || !canRead) {
    requireThat(!req, 'Department locked')
    return response
  }
  const rows = await db.query(
    'select body from private.department_work where hospital_id=$1 and branch_id=$2 and module=$3 and ref<>$4 order by ref',
    [...key, '@review'],
  )
  const records = rows.rows.map((x) => x.body)
  if (req) {
    const index = records.findIndex((x) => x.ref === req.ref)
    const actor = { id: user, roles, denied: permDenies, training }
    if (roles.includes('doctor')) {
      const setting = await db.query(
        'select value from public.hospital_settings where hospital_id=$1',
        [h],
      )
      actor.level = training
        ? 'consultant'
        : setting.rows[0]?.value?.doctorPolicy?.levels?.[user]
    }
    if (id === 39)
      requireThat(
        !permDenies.includes('settings.manage') &&
          !permDenies.includes('reports.view'),
        'Export denied',
      )
    const updated = transition(mod, records[index], req, actor, now, records)
    for (const k of ['patient', 'mother', 'baby']) {
      const patient = updated.data[k]
      if (patient) {
        const match = await db.query(
          'select id from public.patients where hospital_id=$1 and branch_id=$2 and id=$3 and not is_deleted',
          [h, b, patient],
        )
        requireThat(
          match.rows.length === 1,
          'Use an existing patient ID from this branch',
        )
      }
    }
    await store(req.ref, updated.version, updated)
    await audit(req.op, req.ref)
    if (id === 39 && req.op === 'Download archive')
      response.archive = await snapshot(db, h)
    if (index < 0) records.push(updated)
    else records[index] = updated
  } else await audit('view', '*')
  response.records = records.filter(
    (r) => !mod.own || isAdmin || r.history[0].actor === user,
  )
  return response
}
export function registerDepartments(
  app,
  auth,
  asyncRoute,
  transaction,
  training,
) {
  const handle = asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    try {
      const body = req.method === 'POST' ? req.body : null
      if (req.method === 'POST')
        requireThat(typeof body?.op === 'string', 'Action required')
      const result = await transaction(async (db) => {
        if (body?.op === 'Download archive')
          await db.query('set transaction isolation level repeatable read')
        return departmentRequest(
          db,
          req.auth,
          Number(req.params.id),
          body,
          training,
        )
      })
      res.json(result)
    } catch (e) {
      if (e.department) return res.status(403).json({ message: e.message })
      throw e
    }
  })
  app.get('/departments/:id', auth, handle)
  app.post('/departments/:id', auth, handle)
}
