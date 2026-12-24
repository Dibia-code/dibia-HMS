import { action as a, doctor, nurse, requireThat as check } from './core.js'
const staff = [doctor, nurse]
const draft = (name, fields) =>
  a(
    name,
    'new',
    'draft',
    staff,
    { patient: 'id', date: 'date', ...fields, observations: 'note' },
    (d, f, u) => ({ author: u.id, specialty: name }),
  )
export default {
  name: 'Specialist forms',
  read: staff,
  help: 'Document observations only. Signing a form never authorises a prescription, dialysis or chemotherapy.',
  steps: [
    draft('Eye', {
      leftAcuity: 'text',
      rightAcuity: 'text',
      side: ['Left', 'Right', 'Both'],
    }),
    draft('Dental', {
      numbering: ['FDI', 'Universal', 'Palmer'],
      tooth: 'text',
      surface: 'text',
    }),
    draft('Dialysis', {
      session: 'id',
      access: 'text',
      beforeKg: 'number',
      afterKg: 'number',
      durationMinutes: 'number',
    }),
    draft('Physiotherapy', {
      functionalGoal: 'note',
      mobility: ['Independent', 'Assisted', 'Dependent', 'Not assessed'],
      supportRequired: 'note',
      precautions: 'note',
      activity: 'note',
      response: 'note',
      followUp: 'note',
    }),
    draft('Cancer', {
      diagnosis: 'text',
      stage: 'text',
      protocolRef: 'id',
      cycle: 'id',
      followUp: 'note',
    }),
    a(
      'Review form',
      'draft',
      'reviewed',
      [doctor],
      { review: 'note' },
      (d, f, u) => {
        check(
          ['registrar', 'consultant'].includes(u.level) && u.id !== d.author,
          'Independent senior doctor required',
        )
        return { reviewer: u.id }
      },
    ),
  ],
}
