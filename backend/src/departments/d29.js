import {
  action as a,
  doctor,
  nurse,
  day,
  requireThat as check,
} from './core.js'
const staff = [doctor, nurse]
function when(_, f, u, t) {
  check(f.eventDate <= day(t), 'Future event')
}
export default {
  name: 'Birth, death and discharge records',
  read: staff,
  help: 'Use patient IDs. Print signed summaries only. Use approved facility forms for official certification.',
  steps: [
    a(
      'Register birth',
      'new',
      'birth draft',
      staff,
      {
        mother: 'id',
        baby: 'id',
        eventDate: 'date',
        time: 'time',
        place: 'text',
        birthWeightGrams: 'number',
        attendant: 'text',
      },
      (d, f, u, t, rows) => {
        when(d, f, u, t)
        check(
          f.mother !== f.baby &&
            Number(f.birthWeightGrams) > 0 &&
            !rows.some((r) => r.data.baby === f.baby),
          'Verify distinct mother and unique infant, and check weight',
        )
      },
    ),
    a(
      'Record death',
      'new',
      'death draft',
      [doctor],
      {
        patient: 'id',
        eventDate: 'date',
        time: 'time',
        place: 'text',
        confirmation: 'text',
        cause: 'note',
        coronerReferral: ['Required', 'Not required'],
      },
      when,
    ),
    a(
      'Draft discharge',
      'new',
      'discharge draft',
      staff,
      {
        patient: 'id',
        admissionRef: 'id',
        eventDate: 'date',
        diagnosis: 'note',
        course: 'note',
        medicines: 'note',
        pendingResults: 'note',
        followUp: 'note',
      },
      when,
    ),
    a('Draft referral', 'new', 'referral draft', staff, {
      patient: 'id',
      destination: 'text',
      indication: 'note',
      allergies: 'note',
      medicines: 'note',
      summary: 'note',
    }),
    a(
      'Sign document',
      'birth draft|death draft|discharge draft|referral draft',
      'signed',
      [doctor],
      { review: 'note', facilityFormVersion: 'text' },
      (d, f, u) => {
        check(
          ['registrar', 'consultant'].includes(u.level),
          'Qualified senior signatory required',
        )
        check(
          d.coronerReferral !== 'Required',
          'Refer to coroner before certification',
        )
        return { signedBy: u.id }
      },
    ),
  ],
}
