import {
  action as a,
  admin,
  manager,
  doctor,
  requireThat as check,
} from './core.js'
const staff = [admin, manager]
export default {
  name: 'NHMIS and surveillance',
  read: [...staff, doctor],
  help: 'Use current authorised indicator codes. Monthly totals are draft counts. Escalate surveillance alerts immediately through approved channels. No external submission.',
  steps: [
    a(
      'Open reporting period',
      'new',
      'draft',
      staff,
      { periodStart: 'date', formVersion: 'text', organisationUnit: 'id' },
      (_, f, u, t, rows) => {
        check(
          f.periodStart.endsWith('-01') &&
            !rows.some(
              (r) =>
                r.data.periodStart === f.periodStart &&
                r.data.organisationUnit === f.organisationUnit,
            ),
          'One return per organisation and month starting on day 1',
        )
        return { totals: {} }
      },
    ),
    a(
      'Enter indicator',
      'draft',
      'draft',
      staff,
      { indicator: 'id', count: 'number', source: 'text' },
      (d, f) => {
        check(
          Number.isInteger(+f.count) &&
            /^[A-Za-z][A-Za-z0-9_-]+$/.test(f.indicator),
          'Check the code and whole-number count',
        )
        return { totals: { ...d.totals, [f.indicator]: +f.count } }
      },
    ),
    a(
      'Reconcile return',
      'draft',
      'reconciled',
      staff,
      { checkedAgainst: 'note' },
      (d) => check(Object.keys(d.totals).length, 'No counts entered'),
    ),
    a('Log DHIS2 receipt', 'reconciled', 'reported', staff, {
      externalReceipt: 'id',
    }),
    a('Flag surveillance case', 'new', 'urgent', [doctor, ...staff], {
      codedCase: 'id',
      diseaseCode: 'id',
      onset: 'date',
      reportingOfficer: 'text',
    }),
    a('Record notification', 'urgent', 'notified', [doctor, ...staff], {
      recipient: 'text',
      receiptReference: 'id',
      followUp: 'note',
    }),
  ],
}
