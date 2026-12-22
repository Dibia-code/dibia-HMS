import { action as a, admin, manager, requireThat as check } from './core.js'
const leads = [manager, admin]
const people = [
  ...leads,
  'nurse',
  'doctor',
  'receptionist',
  'laboratory_technician',
  'cashier',
  'pharmacist',
  'accountant',
  'inventory_officer',
]
function free(d, f, u, t, rows) {
  check(
    f.end > f.start,
    'Enter a valid shift, splitting overnight work at midnight',
  )
  check(
    !rows.some(
      (r) =>
        r.data.staffId === f.staffId &&
        r.data.date === f.date &&
        r.data.start < f.end &&
        r.data.end > f.start &&
        !['cancelled', 'on leave'].includes(r.status),
    ),
    'Staff already scheduled',
  )
}
function self(d, f, u) {
  check(u.id === d.staffId, 'Use the assigned account')
}
const shift = {
  date: 'date',
  start: 'time',
  end: 'time',
  staffId: 'id',
  unit: 'text',
  duty: 'text',
}
export default {
  name: 'Rota, leave and attendance',
  read: people,
  help: 'Use the account ID of the assigned worker. For the demo, use nurse-A or doctor-A. Shifts use Lagos time and must end the same day.',
  steps: [
    a('Schedule', 'new', 'scheduled', leads, shift, free),
    a(
      'Request leave',
      'scheduled',
      'pending',
      people,
      { leaveType: ['Annual', 'Sick', 'Emergency'] },
      self,
    ),
    a(
      'Approve with cover',
      'pending',
      'scheduled',
      leads,
      { replacement: 'id', skillsConfirmed: ['Verified'] },
      (d, f, u, t, rows) => {
        check(
          u.id !== d.staffId && f.replacement !== d.staffId,
          'Independent approval and replacement required',
        )
        free(d, { ...d, staffId: f.replacement }, u, t, rows)
        return { leaveFor: d.staffId, staffId: f.replacement }
      },
    ),
    a(
      'Decline leave',
      'pending',
      'scheduled',
      leads,
      { decision: 'note' },
      (d, f, u) => check(u.id !== d.staffId, 'Independent decision required'),
    ),
    a('Clock in', 'scheduled', 'present', people, {}, (d, f, u, t) => {
      self(d, f, u)
      return { startedAt: new Date(t).toISOString() }
    }),
    a('Clock out', 'present', 'complete', people, {}, (d, f, u, t) => {
      self(d, f, u)
      return { minutes: Math.floor((t - Date.parse(d.startedAt)) / 60000) }
    }),
    a('Cancel', 'scheduled', 'cancelled', leads, { reason: 'note' }),
  ],
}
