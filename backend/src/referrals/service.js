import { randomUUID } from 'node:crypto'
import { openFor, requireThat as check } from '../departments/core.js'
import { side, prepare, advance } from './policy.js'

export async function referrals(db, actor, req, training = false) {
  const { tenantId: h, branchId: b, sub: u, permDenies = [] } = actor
  check(h && b && u, 'Facility sign-in required')
  const { rows: all } = await db.query(
    `select r.*,s.name || ' / ' || a.name as source,t.name || ' / ' || z.name as target
    from private.referral_routes r
    join public.tenants s on s.id=r.sender and s.status='active'
    join public.tenants t on t.id=r.recipient and t.status='active'
    join public.branches a on a.hospital_id=s.id and a.id=r.origin and not a.is_deleted
    join public.branches z on z.hospital_id=t.id and z.id=r.destination and not z.is_deleted
    where r.active and r.valid_until>now() and
    ((r.sender=$1 and r.origin=$2 and r.clinician=$3) or
     (r.recipient=$1 and r.destination=$2 and r.receiver=$3)) order by r.id for share`,
    [h, b, u],
  )
  const routes = []
  for (const r of all) {
    const direction = side(r, actor)
    if (!direction) continue
    if (training !== true) {
      const { rows } = await db.query(
        `select body from private.department_work where module=29 and ref='@review'
        and ((hospital_id=$1 and branch_id=$2) or (hospital_id=$3 and branch_id=$4)) for share`,
        [r.sender, r.origin, r.recipient, r.destination],
      )
      if (rows.length !== 2 || !rows.every((x) => openFor(29, x.body, false)))
        continue
    }
    routes.push({ ...r, direction })
  }
  const audit = (id, op) =>
    db.query(
      'insert into private.referral_events(referral,actor,hospital_id,branch_id,action) values ($1,$2,$3,$4,$5)',
      [id, u, h, b, op],
    )
  let opened
  const letters = []
  for (const r of routes) {
    const params = [
      r.id,
      r.sender,
      r.origin,
      r.recipient,
      r.destination,
      r.clinician,
      r.receiver,
      r.specialty,
    ]
    if (req?.route === r.id && req.op === 'send') {
      if (training !== true) {
        const setting = await db.query(
          'select value from public.hospital_settings where hospital_id=$1',
          [h],
        )
        check(
          ['registrar', 'consultant'].includes(
            setting.rows[0]?.value?.doctorPolicy?.levels?.[u],
          ),
          'Current signing authority required',
        )
      }
      check(
        r.direction === 'out' &&
          !permDenies.includes('department.write') &&
          !permDenies.includes('referrals.write'),
        'Sending unavailable',
      )
      const { rows } = await db.query(
        `select w.body from private.department_work w
        join public.patients p on p.hospital_id=w.hospital_id and p.branch_id=w.branch_id
        and p.id=w.body->'data'->>'patient' and not p.is_deleted
        where w.hospital_id=$1 and w.branch_id=$2 and w.module=29 and w.ref=$3 for share`,
        [h, b, req.ref],
      )
      const letter = prepare(r, rows[0]?.body, actor, req)
      const id = randomUUID()
      const result = await db.query(
        `insert into private.referral_letters
        (route,sender,origin,recipient,destination,clinician,receiver,specialty,id,source_ref,consent_ref,letter,expires_at,status,handoff)
        values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,least(now()+interval '72 hours',$13::timestamptz),'sent',$14)
        on conflict do nothing`,
        [
          ...params,
          id,
          req.ref,
          req.evidence,
          letter,
          r.valid_until,
          randomUUID(),
        ],
      )
      check(
        result.rowCount === 1,
        'This letter was already sent. Refresh the outbox.',
      )
      await audit(id, 'send')
      opened = { id }
    }
    const { rows } = await db.query(
      `select id,source_ref,handoff,status,expires_at,expires_at<=now() as expired
      from private.referral_letters where route=$1 and sender=$2 and origin=$3 and recipient=$4 and destination=$5
      and clinician=$6 and receiver=$7 and specialty=$8 order by created_at desc for update`,
      params,
    )
    for (const row of rows) {
      if (req && req.op !== 'send' && req.id === row.id && req.route === r.id) {
        check(
          !row.expired &&
            (req.op === 'view' ||
              req.op === 'withdraw' ||
              (!permDenies.includes('department.write') &&
                !permDenies.includes('referrals.write'))),
          'Access unavailable',
        )
        if (req.op === 'accept')
          check(
            typeof req.handoff === 'string' &&
              req.handoff.trim() === row.handoff,
            'Check the patient-held code.',
          )
        const status = advance(r.direction, row.status, req.op, req.confirmed)
        opened = { id: row.id }
        if (req.op === 'view') {
          const data = await db.query(
            'select letter from private.referral_letters where id=$1',
            [row.id],
          )
          opened.letter = data.rows[0].letter
        } else
          await db.query(
            'update private.referral_letters set status=$1 where id=$2',
            [status, row.id],
          )
        row.status = status
        await audit(row.id, req.op)
      }
      letters.push({
        route: r.id,
        id: row.id,
        ref: r.direction === 'out' ? row.source_ref : undefined,
        handoff:
          r.direction === 'out' && !row.expired && row.status === 'sent'
            ? row.handoff
            : undefined,
        expires: row.expires_at,
        status: row.expired ? 'expired' : row.status,
      })
    }
  }
  check(!req || opened, 'Referral unavailable.')
  return {
    training,
    routes: routes.map(({ id, source, target, direction, specialty }) => ({
      id,
      source,
      target,
      direction,
      specialty,
    })),
    letters,
    opened,
  }
}
export function registerReferrals(
  app,
  auth,
  asyncRoute,
  transaction,
  training,
) {
  const handler = asyncRoute(async (req, res) => {
    res.set('Cache-Control', 'private, no-store')
    try {
      const body = req.method === 'POST' ? req.body : null
      if (req.method === 'POST')
        check(typeof body?.op === 'string', 'Action required')
      res.json(
        await transaction((db) => referrals(db, req.auth, body, training)),
      )
    } catch (e) {
      if (e.department) return res.status(403).json({ message: e.message })
      throw e
    }
  })
  app.get('/referrals', auth, handler)
  app.post('/referrals', auth, handler)
}
