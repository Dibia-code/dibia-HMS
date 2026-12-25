import {
  action as a,
  admin,
  doctor,
  manager,
  day,
  requireThat as check,
} from './core.js'
const staff = [admin, manager, 'mortuary_attendant'],
  pay = 'cashier'
const charge = (d, t) =>
  (1 + (Date.parse(day(t)) - Date.parse(d.arrival)) / 86400000) *
  Number(d.dailyNaira)
const checkTag = (d, f, u, t, rows, ref) => {
  check(
    !d.holdActive &&
      f.tag === ref &&
      d.certificate &&
      d.deathConfirmation &&
      d.authority,
    'Hold, missing authority, death record or tag mismatch',
  )
  check(d.paid + d.waived >= charge(d, t), 'Daily balance outstanding')
}
const active = 'stored|post-mortem|release pending'
export default {
  name: 'Mortuary',
  read: [...staff, doctor, pay],
  help: 'Use the barcoded tag as reference. Unknown persons may use the assigned tag. Record identity document references only. Charges count Lagos arrival and release days.',
  steps: [
    a(
      'Receive',
      'new',
      'stored',
      staff,
      {
        source: ['Ward', 'Emergency', 'Outside'],
        identity: 'text',
        arrival: 'date',
        arrivalTime: 'time',
        broughtBy: 'text',
        location: 'text',
        belongings: 'note',
        dailyNaira: 'number',
        hold: ['Police', 'Coroner', 'None'],
      },
      (_, f, u, t) => {
        check(f.arrival <= day(t), 'Future arrival')
        return {
          receiver: u.id,
          holdActive: f.hold !== 'None',
          paid: 0,
          waived: 0,
        }
      },
    ),
    a(
      'Move',
      active,
      'stored',
      staff,
      { location: 'text', custodian: 'text', movementReason: 'note' },
      (d) => ({ next: d.pendingPost ? 'post-mortem' : 'stored' }),
    ),
    a(
      'Place hold',
      active,
      'stored',
      staff,
      { hold: ['Police', 'Coroner'], holdRef: 'text' },
      (d) => ({
        holdActive: true,
        next: d.pendingPost ? 'post-mortem' : 'stored',
      }),
    ),
    a(
      'Clear hold',
      'stored',
      'stored',
      [admin],
      { clearanceAuthority: 'text', clearanceRef: 'id' },
      (d) => {
        check(d.holdActive, 'No active hold')
        return { holdActive: false }
      },
    ),
    a(
      'Request post-mortem',
      'stored',
      'post-mortem',
      [doctor],
      { request: 'note' },
      () => ({ pendingPost: true }),
    ),
    a(
      'Record post-mortem',
      'post-mortem',
      'stored',
      [doctor],
      { resultRef: 'id' },
      () => ({ pendingPost: false }),
    ),
    a('Verify death documents', 'stored', 'stored', [doctor], {
      deathConfirmation: 'id',
      certificate: 'id',
    }),
    a(
      'Record settlement',
      'stored',
      'stored',
      [pay],
      { receipt: 'id', amount: 'number' },
      (d, f, u, t) => {
        check(
          +f.amount === charge(d, t) - d.paid - d.waived,
          'Pay the current balance only',
        )
        return { paid: d.paid + Number(f.amount) }
      },
    ),
    a(
      'Apply documented waiver',
      'stored',
      'stored',
      [admin],
      { welfareApproval: 'id', reason: 'note', waiverNaira: 'number' },
      (d, f, u, t) => {
        check(
          +f.waiverNaira <= charge(d, t) - d.paid - d.waived,
          'Waiver exceeds remaining bill',
        )
        return { waived: d.waived + Number(f.waiverNaira) }
      },
    ),
    a(
      'Check release',
      'stored',
      'release pending',
      staff,
      { collector: 'text', identityRef: 'id', authority: 'id', tag: 'id' },
      (d, f, u, ...rest) => {
        checkTag({ ...d, ...f }, f, u, ...rest)
        return { checker: u.id }
      },
    ),
    a(
      'Release',
      'release pending',
      'released',
      staff,
      { tag: 'id' },
      (d, f, u, ...rest) => {
        checkTag(d, f, u, ...rest)
        check(u.id !== d.checker, 'Second staff required')
      },
    ),
    a('Return for review', 'release pending', 'stored', staff, {
      returnReason: 'note',
    }),
  ],
  summary: (d, t) =>
    'Outstanding ₦' +
    (charge(d, t) - d.paid - d.waived).toLocaleString('en-NG'),
}
