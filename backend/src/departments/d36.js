import { action as a, admin, manager, requireThat as check } from './core.js'
const leads = [admin, manager]
export default {
  name: 'Incidents and complaints',
  read: leads,
  help: 'Restricted intake. Use case codes and omit personal details. Escalate immediate dangers directly before recording the event.',
  steps: [
    a(
      'Open case',
      'new',
      'open',
      leads,
      {
        type: ['Incident', 'Complaint', 'Near miss'],
        severity: ['Immediate', 'Routine'],
        subjectStaffCode: 'id',
        facts: 'note',
        immediateAction: 'note',
      },
      (_, f, u) => ({
        next: f.severity === 'Immediate' ? 'urgent' : 'open',
        reportedBy: u.id,
      }),
    ),
    a(
      'Assign reviewer',
      'urgent|open',
      'investigating',
      leads,
      { reviewerId: 'id', deadline: 'date', escalation: 'note' },
      (d, f) =>
        check(
          ![d.subjectStaffCode, d.reportedBy].includes(f.reviewerId),
          'Independent reviewer required',
        ),
    ),
    a(
      'Record finding',
      'investigating',
      'action due',
      leads,
      { finding: 'note', correctiveAction: 'note' },
      (d, f, u) => check(u.id === d.reviewerId, 'Assigned reviewer only'),
    ),
    a(
      'Resolve',
      'action due',
      'resolved',
      leads,
      { outcome: 'note', privateResponse: 'note' },
      (d, f, u) =>
        check(u.id !== d.subjectStaffCode, 'Conflicted staff cannot resolve'),
    ),
    a('Reopen', 'resolved', 'open', leads, { reason: 'note' }),
  ],
}
