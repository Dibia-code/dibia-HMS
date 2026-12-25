import { personal, reviewLink } from '../src/care/routes.js'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync, readdirSync } from 'node:fs'
import assert from 'node:assert/strict'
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
  await db.exec(
    "update tenants set status='active';update patients set date_of_birth='1980-04-10' where id='P1';insert into patients(id,hospital_id,branch_id,date_of_birth) values('child','H1','B1','2019-04-10');insert into visits(id,hospital_id,branch_id,patient_id,status) values('V1','H1','B1','P1','waiting')",
  )
  const client = {
    query: async (...args) => {
      const r = await db.query(...args)
      return { ...r, rowCount: r.affectedRows || r.rows.length }
    },
  }
  const me = (op, data = {}, subject = 'member') => personal(client, subject, { ...data, op })
  const staff = { tenantId: 'H1', branchId: 'B1', sub: 'staff' }
  const register = await me('register', { name: 'Test Member' })
  assert.equal(register.number, (await me('register', { name: 'Duplicate' })).number)
  const pair = await me('pair', { kind: 'self' })
  const evidence = { patientId: 'P1', kind: 'self', verified: true, code: pair.code, evidence: 'ref-12' }
  await assert.rejects(reviewLink(client, { ...staff, branchId: 'B2' }, evidence))
  await assert.rejects(me('accept', { id: pair.id, consent: true }))
  await assert.rejects(reviewLink(client, staff, { ...evidence, patientId: 'child' }))
  await reviewLink(client, staff, evidence)
  await assert.rejects(reviewLink(client, staff, evidence))
  await assert.rejects(me('home', pair))
  await db.exec(
    "update patients set attributes=jsonb_build_object('identityPending',true) where id='P1'",
  )
  await assert.rejects(me('accept', { ...pair, consent: true }))
  assert.deepEqual((await me('account')).links, [])
  await db.exec("update patients set attributes='{}' where id='P1'")
  await me('accept', { ...pair, consent: true })
  await me('register', { name: 'Other Member' }, 'other')
  await assert.rejects(me('home', pair, 'other'))
  assert.equal((await me('home', pair)).visits.length, 1)
  await db.exec("update patients set is_deleted=true where id='P1'")
  await assert.rejects(me('home', pair))
  assert.deepEqual((await me('account')).links, [])
  await db.exec("update patients set is_deleted=false where id='P1'")
  const guardian = await me('pair', { kind: 'guardian' }, 'other')
  const request = {
    ...evidence,
    patientId: 'child',
    kind: 'guardian',
    code: guardian.code,
    expires: new Date(Date.now() + 86400000),
  }
  await assert.rejects(reviewLink(client, staff, request))
  await reviewLink(client, staff, { ...request, authorityVerified: true })
  await me('accept', { ...guardian, consent: true }, 'other')
  assert.deepEqual(await me('home', guardian, 'other'), { status: null })
  await db.exec("update patients set date_of_birth='1990-02-01'")
  await assert.rejects(me('home', guardian, 'other'))
  await me('withdraw', pair)
  await assert.rejects(me('home', pair))
  const expired = await me('pair', { kind: 'self' })
  await db.exec("update care_links set claim_until=now()-interval '1 minute'")
  await assert.rejects(reviewLink(client, staff, { ...evidence, code: expired.code }))
  for (let i = 0; i < 5; i++) await me('pair', { kind: 'self' })
  await assert.rejects(me('pair', { kind: 'self' }))
  await db.exec('set role authenticated')
  await assert.rejects(db.query('select * from public.care_members'))
  console.log('Member, guardian, expiry and access checks passed')
} finally {
  await db.close()
}
