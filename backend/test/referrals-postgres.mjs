import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { departmentRequest } from '../src/departments/service.js'
import { snapshot } from '../src/departments/archive.js'
const db = new PGlite()
try {
  await db.exec(
    'create role anon;create role authenticated;create role service_role;create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$ select null::uuid $$;create schema storage;create table storage.buckets(id text primary key,name text, public boolean,file_size_limit bigint,allowed_mime_types text[]);create table storage.objects(bucket_id text,name text)',
  )
  const path = 'backend/supabase/migrations/'
  for (const f of readdirSync(path)
    .filter((f) => f.endsWith('.sql'))
    .sort()) {
    console.log(f)
    await db.exec(readFileSync(path + f, 'utf8'))
  }
  await db.exec(
    "insert into public.tenants (id,slug,name) values ('H1','one','Fixture One'),('H2','two','Fixture Two');insert into public.branches(id,hospital_id,name) values ('B1','H1','One'),('B2','H2','Two'); insert into public.patients (id,hospital_id,branch_id) values ('P1','H1','B1'),('P2','H2','B2')",
  )
  const staff = {
    tenantId: 'H1',
    branchId: 'B1',
    sub: '11111111-1111-1111-1111-111111111111',
    roles: ['facility_admin'],
  }
  const call = (id, req, actor = staff, training = true) =>
    db.transaction((tx) => departmentRequest(tx, actor, id, req, training))
  const { referrals } = await import('../src/referrals/service.js')
  const doc = { ...staff, roles: ['doctor'] }
  const lab = {
    tenantId: 'H2',
    branchId: 'B2',
    sub: '22222222-2222-2222-2222-222222222222',
    roles: ['laboratory_technician'],
  }
  const route = '33333333-3333-3333-3333-333333333333'
  await db.exec(
    `update public.tenants set status='active';insert into private.referral_routes values ('${route}','H1','B1','${doc.sub}','H2','B2','${lab.sub}','laboratory_technician','TEST',now()+interval '1 day',true)`,
  )
  const send = {
    op: 'send',
    route,
    ref: 'TEST01',
    consent: true,
    evidence: 'C123',
  }
  const api = (who, body = null, training = true) =>
    db.transaction((tx) => referrals(tx, who, body, training))
  const r = (await api(doc)).routes[0]
  await call(
    29,
    {
      op: 'Draft referral',
      ref: send.ref,
      fields: {
        patient: 'P1',
        destination: r.target + ' · ' + route,
        indication: 'Review',
        summary: 'Fictional',
        medicines: 'Unknown',
        allergies: 'Unknown',
      },
      version: 0,
    },
    doc,
  )
  await assert.rejects(api(doc, send))
  await call(
    29,
    {
      op: 'Sign document',
      ref: send.ref,
      fields: { review: 'Checked', facilityFormVersion: '1' },
      version: 1,
    },
    doc,
  )
  await assert.rejects(api(doc, send, false))
  const sent = (await api(doc, send)).letters[0]
  await assert.rejects(api(doc, send))
  assert.equal((await api({ ...lab, branchId: 'B1' })).letters.length, 0)
  const request = { route, id: sent.id, op: 'view' }
  await assert.rejects(api(lab, request))
  assert.equal((await api(lab)).letters[0].handoff, undefined)
  await assert.rejects(
    api(lab, { ...request, op: 'accept', confirmed: true, handoff: 'wrong' }),
  )
  await api(lab, {
    ...request,
    op: 'accept',
    confirmed: true,
    handoff: sent.handoff,
  })
  assert.equal((await api(lab, request)).opened.letter.summary, 'Fictional')
  await db.exec('update private.referral_routes set active=false')
  await assert.rejects(api(lab, request))
  await db.exec('update private.referral_routes set active=true')
  await db.exec(
    "update private.referral_letters set expires_at=now()-interval '1 day'",
  )
  await assert.rejects(api(lab, request))
  await db.exec(
    "update private.referral_letters set expires_at=now()+interval '1 hour'",
  )
  await api(lab, { ...request, op: 'complete' })
  await api(doc, { ...request, op: 'withdraw' })
  await assert.rejects(api(lab, request))
  assert.equal(
    (await db.query('select * from private.referral_events')).rows.length,
    5,
  )
  const own = await snapshot(db, 'H1')
  const other = await snapshot(db, 'H2')
  assert.equal(own.tables.referrals_sent.length, 1)
  assert.equal(own.tables.referrals_sent[0].handoff, undefined)
  assert.equal(other.tables.referrals_sent.length, 0)
  assert.ok(!JSON.stringify(other).includes('Fictional'))
  console.log('PASS private two-facility transfer')
} finally {
  await db.close()
}
