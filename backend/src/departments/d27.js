import {
  action as a,
  lab,
  doctor,
  nurse,
  day,
  requireThat as check,
} from './core.js'
function clearance(d, t) {
  check(
    d.screen === 'Clear' && d.storage === 'Cleared' && day(t) < d.expiry,
    'Hold expired, unscreened, reactive or quarantined unit',
  )
}
function match(d, f, u, t, rows, ref) {
  clearance(d, t)
  check(
    d.crossmatch === 'Compatible' &&
      f.barcode === ref &&
      f.patient === d.patient,
    'Mismatch or compatibility not confirmed',
  )
}
function second(key) {
  return (...args) => {
    match(...args)
    check(args[0][key] !== args[2].id, 'A second person must confirm')
  }
}
const scan = { barcode: 'id', patient: 'id' }
export default {
  name: 'Blood bank',
  read: [lab, doctor, nurse],
  help: 'Use the unit barcode as reference. Enter coded donor IDs only. The laboratory records compatibility. Expiry date is the first unusable day.',
  steps: [
    a(
      'Receive unit',
      'new',
      'quarantine',
      [lab],
      {
        donorCode: 'id',
        donation: 'id',
        collection: 'date',
        component: ['Red cells', 'Plasma', 'Platelets', 'Whole blood'],
        group: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'],
        location: 'text',
        expiry: 'date',
      },
      (_, f, u, t) => {
        check(
          f.collection <= day(t) && f.expiry > day(t),
          'Check collection or expiry date',
        )
      },
    ),
    a(
      'Screen',
      'quarantine',
      'available',
      [lab],
      {
        screen: ['Clear', 'Reactive', 'Incomplete'],
        report: 'id',
        storage: ['Cleared', 'Hold'],
      },
      (_, f) => ({
        next:
          f.screen === 'Reactive'
            ? 'rejected'
            : f.screen === 'Clear' && f.storage === 'Cleared'
              ? 'available'
              : 'quarantine',
      }),
    ),
    a(
      'Request',
      'available',
      'requested',
      [doctor],
      { patient: 'id', indication: 'note' },
      (d, f, u, t) => {
        clearance(d, t)
        check(
          ['house_officer', 'registrar', 'consultant'].includes(u.level),
          'Qualified doctor required',
        )
      },
    ),
    a(
      'Reserve',
      'requested',
      'reserved',
      [lab],
      {
        specimen: 'id',
        crossmatch: ['Compatible', 'Incompatible'],
        evidence: 'id',
      },
      (d, f, u, t) => {
        clearance(d, t)
        return {
          next: f.crossmatch === 'Compatible' ? 'reserved' : 'incompatible',
        }
      },
    ),
    a(
      'Emergency approval',
      'reserved',
      'emergency',
      [doctor],
      { reason: 'note' },
      (d, f, u, t) => {
        clearance(d, t)
        check(
          ['consultant', 'registrar'].includes(u.level),
          'Senior approval required',
        )
        return { senior: u.id }
      },
    ),
    a(
      'Check issue',
      'reserved|emergency',
      'issue pending',
      [lab],
      scan,
      (...args) => {
        match(...args)
        return { issuer: args[2].id }
      },
    ),
    a(
      'Confirm issue',
      'issue pending',
      'issued',
      [lab, nurse],
      scan,
      second('issuer'),
    ),
    a(
      'Scan bedside',
      'issued',
      'bedside pending',
      [nurse, doctor],
      scan,
      (...args) => {
        match(...args)
        return { bedside: args[2].id }
      },
    ),
    a(
      'Confirm bedside',
      'bedside pending',
      'administered',
      [nurse, doctor],
      scan,
      second('bedside'),
    ),
    a('Report reaction', 'administered|reviewed', 'critical', [doctor, nurse], {
      reaction: 'note',
      escalatedTo: 'text',
    }),
    a('Acknowledge reaction', 'critical', 'reviewed', [doctor], {
      response: 'note',
    }),
    a(
      'Quarantine unit',
      'available|requested|reserved|emergency|issue pending|issued|bedside pending',
      'held',
      [lab, nurse],
      { holdReason: 'note' },
    ),
    a(
      'Record disposal',
      'held|rejected|incompatible|quarantine',
      'disposed',
      [lab],
      { disposal: 'note' },
    ),
  ],
}
