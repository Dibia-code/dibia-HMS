import {
  action as a,
  admin,
  manager,
  nurse,
  requireThat as check,
} from './core.js'
const staff = [admin, manager, 'inventory_officer', nurse]
const leads = [admin, manager, 'inventory_officer']
export default {
  name: 'Equipment, oxygen and supplies',
  read: staff,
  help: 'Use a separate asset, cylinder or batch reference. Record movement and release checks for each.',
  steps: [
    a('Register equipment', 'new', 'ready', leads, {
      asset: 'text',
      location: 'text',
      serviceDue: 'date',
    }),
    a('Report fault', 'ready', 'isolated', staff, { fault: 'note' }),
    a(
      'Record repair',
      'isolated',
      'testing',
      leads,
      { engineer: 'text', workDone: 'note' },
      (_, f, u) => ({ repairer: u.id }),
    ),
    a(
      'Clear equipment',
      'testing',
      'ready',
      leads,
      { testRef: 'id', serviceDue: 'date' },
      (d, f, u) => check(d.repairer !== u.id, 'Independent clearance required'),
    ),
    a(
      'Record oxygen',
      'new|oxygen|low oxygen',
      'oxygen',
      staff,
      { location: 'text', availableLitres: 'number', reserveLitres: 'number' },
      (_, f) => ({
        next: +f.availableLitres <= +f.reserveLitres ? 'low oxygen' : 'oxygen',
      }),
    ),
    a('Receive sterile load', 'new', 'held', staff, {
      batch: 'id',
      steriliser: 'id',
      items: 'text',
    }),
    a(
      'Check cycle',
      'held',
      'sterile',
      leads,
      { cycleRef: 'id', cycleResult: ['Passed', 'Failed'] },
      (_, f) => ({ next: f.cycleResult === 'Passed' ? 'sterile' : 'held' }),
    ),
    a(
      'Receive soiled linen',
      'new',
      'soiled',
      staff,
      { pieces: 'number', source: 'text' },
      (_, f) =>
        check(Number.isInteger(+f.pieces) && +f.pieces > 0, 'Check count'),
    ),
    a(
      'Confirm laundry',
      'soiled',
      'clean',
      staff,
      { washedPieces: 'number', processRef: 'id' },
      (d, f) => check(+d.pieces === +f.washedPieces, 'Count mismatch'),
    ),
    a('Issue batch', 'clean|sterile', 'issued', staff, {
      destination: 'text',
      receivedBy: 'text',
    }),
  ],
}
