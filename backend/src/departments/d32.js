import { action as a, admin, manager, requireThat as check } from './core.js'
const staff = ['accountant', admin, manager]
export default {
  name: 'NHIA claims',
  read: staff,
  help: 'Record externally verified membership, tariff and authorisation. Search for a batch to reconcile its claims. No transmission to NHIA.',
  steps: [
    a(
      'Verify enrolment',
      'new',
      'eligible',
      staff,
      {
        patient: 'id',
        membership: 'id',
        serviceDate: 'date',
        coverStart: 'date',
        coverEnd: 'date',
        verificationRef: 'id',
        claimLine: 'id',
      },
      (_, f, u, t, rows) => {
        check(
          f.coverStart <= f.serviceDate && f.serviceDate <= f.coverEnd,
          'Member not covered on service date',
        )
        check(
          !rows.some((r) => r.data.claimLine === f.claimLine),
          'Claim line already billed',
        )
      },
    ),
    a(
      'Authorise tariff',
      'eligible|rejected',
      'authorised',
      staff,
      {
        authorisationCode: 'id',
        tariffCode: 'id',
        tariffVersion: 'text',
        unitNaira: 'number',
        quantity: 'number',
      },
      (d, f) => {
        const qty = +f.quantity,
          kobo = Math.round(+f.unitNaira * 100) * qty
        check(
          Number.isInteger(qty) && Number.isSafeInteger(kobo) && kobo > 0,
          'Check tariff and quantity',
        )
        return { totalNaira: kobo / 100 }
      },
    ),
    a('Add to batch', 'authorised', 'batched', staff, { batch: 'id' }, (d, f) =>
      check(d.batch !== f.batch, 'Choose a new batch for resubmission'),
    ),
    a(
      'Record external submission',
      'batched',
      'submitted',
      staff,
      { submissionRef: 'id' },
      (d, f) => {
        check(d.submissionRef !== f.submissionRef, 'Repeated submission')
        return { attempt: (d.attempt || 0) + 1 }
      },
    ),
    a('Record rejection', 'submitted', 'rejected', staff, {
      rejectionCode: 'id',
      correctionNeeded: 'note',
    }),
    a(
      'Record remittance',
      'submitted',
      'settled',
      staff,
      { remittance: 'id', amountNaira: 'number' },
      (d, f) =>
        check(d.totalNaira === +f.amountNaira, 'Reconcile payment discrepancy'),
    ),
  ],
}
