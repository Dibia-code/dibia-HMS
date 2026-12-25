import test from 'node:test'
import assert from 'node:assert/strict'
import { nextStep, consoleLogin } from '../src/shared/care.js'
import { trainingClaim } from '../src/shared/careTraining.js'
import { careSummary } from '../src/care/summary.js'
import { defaultHospitalConfig } from '../src/hospital.js'

test('training code expires, has limited attempts and is one-use', () => {
  let time = 1
  const check = trainingClaim('123456', () => time)
  assert.equal(check('123456', 'wrong'), false)
  assert.equal(check('123456', '1988-04-12'), true)
  assert.equal(check('123456', '1988-04-12'), false)
  const expired = trainingClaim('123456', () => time)
  time += 600000
  assert.equal(expired('123456', '1988-04-12'), false)
  const blocked = trainingClaim('123456')
  for (let i = 0; i < 5; i++) blocked('', '')
  assert.equal(blocked('123456', '1988-04-12'), false)
})
test('shared contact never joins records and guardian sees status only', () => {
  const v = {
    hospitalId: 'A',
    patientId: 'child',
    id: '1',
    phone: 'shared',
    status: 'at_cashier',
    clinical: { draft: 'private' },
    charges: [{ type: 'consultation', qty: 1, unitPrice: 3000 }],
  }
  const visits = [v, { ...v, patientId: 'sibling' }, { ...v, hospitalId: 'B' }]
  const p = {
    ...v,
    visitId: '1',
    type: 'payment',
    amount: 500,
    methods: [{ method: 'cash', amount: 500 }],
  }
  const payments = [
    p,
    { ...p, patientId: 'sibling' },
    { ...p, visitId: 'other' },
    { ...p, syncConflict: true },
  ]
  const args = ['A', 'child', visits, payments, defaultHospitalConfig()]
  const result = careSummary(...args)
  assert.equal(result.balance, 3000)
  assert.equal(result.visits.length, 1)
  assert.equal(result.receipts.length, 1)
  assert.ok(!JSON.stringify(result).includes('private'))
  assert.deepEqual(careSummary(...args, 'guardian'), { status: 'at_cashier' })
  assert.throws(() => careSummary(...args, 'family'))
})
test('clearance never tells someone to leave without instructions', () => {
  assert.match(nextStep({ status: 'pending_discharge' })[1], /Wait/)
  assert.match(nextStep({ status: 'at_cashier' }, 0)[0], /Reception/)
  assert.equal(consoleLogin('javascript:alert(1)'), null)
  assert.equal(consoleLogin('https://console.example.org'), 'https://console.example.org/login')
})

import { generateKeyPairSync } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { registerCare } from '../src/care/routes.js'

test('personal authentication requires a fresh verified personal token from the configured issuer', (t) => {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const original = process.env
  process.env = {
    ...original,
    CARE_ENABLED: 'false',
    CARE_ISSUER: 'fixture',
    CARE_PUBLIC_KEY: publicKey.export({ format: 'pem', type: 'spki' }),
  }
  t.after(() => {
    process.env = original
  })
  const routes = new Map()
  const app = { post: (path, ...args) => routes.set(path, args) }
  const middleware = { requireRole: () => {}, requirePermission: () => {}, asyncRoute: (f) => f }
  registerCare(app, middleware)
  assert.equal(routes.size, 0)
  process.env.CARE_ENABLED = 'true'
  registerCare(app, middleware)
  const authenticate = routes.get('/care/me').at(-2)
  const now = Math.floor(Date.now() / 1000)
  function verify(extra = {}, prefix = 'Bearer ') {
    const token = jwt.sign(
      {
        sub: 'member',
        iss: 'fixture',
        aud: 'dibia-personal',
        iat: now,
        exp: now + 120,
        workspace: 'personal',
        contact_verified: true,
        ...extra,
      },
      privateKey,
      { algorithm: 'RS256' },
    )
    const req = { get: () => prefix + token }
    return authenticate(req, { sendStatus: (n) => n }, () => req.careSubject)
  }
  assert.equal(verify(), 'member')
  for (const change of [
    { workspace: 'staff' },
    { workspace: 'console' },
    { contact_verified: false },
    { aud: 'staff' },
    { iss: 'other' },
    { iat: now + 60 },
    { iat: now - 400 },
    { exp: now - 1 },
    { sub: ' ' },
  ])
    assert.equal(verify(change), 401)
  assert.equal(verify({}, ''), 401)
})
