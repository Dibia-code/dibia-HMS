import {
  action as a,
  admin,
  doctor,
  nurse,
  manager,
  lab,
  requireThat as check,
} from './core.js'
const team = [
  admin,
  doctor,
  nurse,
  manager,
  lab,
  'receptionist',
  'pharmacist',
  'cashier',
  'accountant',
  'inventory_officer',
]
export default {
  name: 'Help desk and training',
  own: true,
  read: team,
  help: 'No patient details or passwords. For training choose Open practice in a browser demo. Real records must stay out of practice.',
  steps: [
    a('Request help', 'new', 'waiting', team, {
      area: ['Sign-in', 'Sync', 'Device', 'Billing', 'Other'],
      deviceAlias: 'id',
      errorCode: 'id',
      priority: ['Normal', 'Urgent'],
    }),
    a('Respond', 'waiting|reopened', 'answered', [admin], { guidance: 'note' }),
    a(
      'Reopen ticket',
      'answered',
      'reopened',
      team,
      { reason: ['Still failing', 'Instructions unclear'] },
      (d, f, u, t, rows, ref) =>
        check(
          rows.find((r) => r.ref === ref)?.history[0].actor === u.id,
          'Reporter only',
        ),
    ),
    a(
      'Confirm resolution',
      'answered',
      'closed',
      team,
      { result: ['Resolved'] },
      (d, f, u, t, rows, ref) =>
        check(
          rows.find((r) => r.ref === ref)?.history[0].actor === u.id,
          'Reporter only',
        ),
    ),
  ],
}
