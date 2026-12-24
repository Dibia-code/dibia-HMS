import { hmsDemoModeEnabled } from '@/lib/runtimeMode'
import { uuid } from '@/lib/id'
import {
  advance,
  prepare,
  destination,
  side,
} from '../../../../backend/src/referrals/policy'
import { transition } from '../../../../backend/src/departments/core'
import d29 from '../../../../backend/src/departments/d29'

export const demo = hmsDemoModeEnabled()
const route = {
  id: 'TRAINING-AB',
  source: 'Sample Clinic / Aba',
  target: 'Sample Diagnostics / Umuahia',
  sender: 'demo1',
  origin: 'A',
  recipient: 'demo2',
  destination: 'B',
  clinician: 'doctor-A',
  receiver: 'lab-B',
  specialty: 'laboratory_technician',
}
const doctor = {
  tenantId: 'demo1',
  branchId: 'A',
  sub: 'doctor-A',
  id: 'doctor-A',
  roles: ['doctor'],
  level: 'consultant',
}
const lab = {
  tenantId: 'demo2',
  branchId: 'B',
  sub: 'lab-B',
  roles: ['laboratory_technician'],
}
const key = 'dibia.demo.referrals.v1'
export const documents = () =>
  JSON.parse(localStorage.getItem('dibia.demo.department.v1.29') || '[]')

export function sampleLetter() {
  const ref = 'DEMO-' + uuid().slice(0, 8).toUpperCase()
  const draft = transition(
    d29,
    null,
    {
      ref,
      op: 'Draft referral',
      version: 0,
      fields: {
        patient: 'TEST09',
        destination: destination(route),
        indication: 'Full blood count',
        summary: 'Fictional follow-up visit',
        allergies: 'Not recorded',
        medicines: 'Not recorded',
      },
    },
    doctor,
    Date.now(),
  )
  const signed = transition(
    d29,
    draft,
    {
      ref,
      op: 'Sign document',
      version: 1,
      fields: { review: 'Training only', facilityFormVersion: 'Demo' },
    },
    doctor,
    Date.now(),
  )
  localStorage.setItem(
    'dibia.demo.department.v1.29',
    JSON.stringify([...documents(), signed]),
  )
}
function rehearsal(inbox, req) {
  const actor = inbox ? lab : doctor
  const direction = side(route, actor)
  const rows = JSON.parse(localStorage.getItem(key) || '[]')
  let opened
  if (req) {
    if (req.route !== route.id) throw Error('Unknown destination')
    let row = rows.find((r) => r.id === req.id)
    if (req.op === 'send') {
      const letter = prepare(
        route,
        documents().find((d) => d.ref === req.ref),
        actor,
        req,
      )
      if (rows.some((r) => r.ref === req.ref)) throw Error('Already sent')
      row = {
        id: uuid(),
        route: route.id,
        ref: req.ref,
        status: 'sent',
        expires: Date.now() + 72 * 3600000,
        letter,
        handoff: uuid(),
        events: [],
        evidence: req.evidence,
      }
      rows.unshift(row)
    } else {
      if (!row || row.expires <= Date.now()) throw Error('Referral unavailable')
      if (req.op === 'accept' && req.handoff.trim() !== row.handoff)
        throw Error('Check the patient-held code.')
      row.status = advance(direction, row.status, req.op, req.confirmed)
      if (req.op === 'view') opened = { id: row.id, letter: row.letter }
    }
    row.events.push({ op: req.op, actor: actor.sub, at: Date.now() })
    localStorage.setItem(key, JSON.stringify(rows))
  }
  return {
    training: true,
    routes: [{ ...route, direction }],
    opened,
    letters: rows.map(({ id, status, ref, expires, handoff }) => ({
      id,
      route: route.id,
      status: expires <= Date.now() ? 'expired' : status,
      expires,
      ref: inbox ? undefined : ref,
      handoff:
        !inbox && status === 'sent' && expires > Date.now()
          ? handoff
          : undefined,
    })),
  }
}

export async function exchange(remote, inbox, req) {
  if (demo) return rehearsal(inbox, req)
  if (!remote.configured || !navigator.onLine)
    throw Error('Reconnect before sharing. Nothing is queued for sending.')
  const res = await remote.request(remote.baseUrl + '/referrals', {
    method: req ? 'POST' : 'GET',
    credentials: 'include',
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json' },
    body: req ? JSON.stringify(req) : undefined,
  })
  if (!res.ok)
    throw Error(
      'Referral access unavailable. Check the route, code and permissions, then refresh.',
    )
  return res.json()
}
