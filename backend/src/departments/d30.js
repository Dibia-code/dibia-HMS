import {
  action as a,
  doctor,
  nurse,
  lab,
  requireThat as check,
  day,
} from './core.js'
const team = [doctor, lab]
export default {
  name: 'Imaging',
  read: [...team, nurse],
  help: 'Link a diagnostic order. Store only the restricted archive identifier here. Critical results remain open until acknowledged.',
  steps: [
    a(
      'Schedule',
      'new',
      'scheduled',
      team,
      {
        patient: 'id',
        orderRef: 'id',
        modality: ['Ultrasound', 'CT', 'MRI', 'X-ray', 'Other'],
        room: 'text',
        date: 'date',
        time: 'time',
      },
      (_, f, u, t, rows) => {
        check(
          f.date >= day(t) &&
            !rows.some(
              (r) =>
                r.data.orderRef === f.orderRef ||
                (r.data.date === f.date &&
                  r.data.time === f.time &&
                  r.data.room.toLowerCase() === f.room.toLowerCase()),
            ),
          'Order, date or slot unavailable',
        )
      },
    ),
    a(
      'Safety check',
      'scheduled|hold',
      'screened',
      [nurse, ...team],
      {
        pregnancy: ['Cleared', 'Not applicable', 'Review'],
        contrastAllergy: ['Cleared', 'No contrast', 'Review'],
        kidneyFunction: ['Cleared', 'Not applicable', 'Review'],
        assessment: 'note',
      },
      (_, f) => ({
        next: Object.values(f).includes('Review') ? 'hold' : 'screened',
      }),
    ),
    a('Record study', 'screened', 'acquired', team, { privateArchiveId: 'id' }),
    a(
      'Sign report',
      'acquired',
      'signed',
      [doctor],
      {
        findings: 'note',
        impression: 'note',
        priority: ['Routine', 'Critical'],
        recipient: 'text',
      },
      (d, f, u) => {
        check(
          ['consultant', 'registrar'].includes(u.level),
          'Senior signature required',
        )
        return {
          signedBy: u.id,
          next: f.priority === 'Critical' ? 'critical' : 'signed',
        }
      },
    ),
    a(
      'Acknowledge critical result',
      'critical',
      'acknowledged',
      [doctor],
      { response: 'note' },
      (d, f, u) => {
        check(
          d.signedBy !== u.id &&
            ['consultant', 'registrar', 'house_officer'].includes(u.level),
          'Separate receiving clinician required',
        )
      },
    ),
  ],
}
