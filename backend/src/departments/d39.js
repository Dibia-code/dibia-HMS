import { action as a, admin, requireThat as check } from './core.js'
const staff = [admin, 'ceo_owner']
export default {
  name: 'Hospital data export',
  read: staff,
  help: 'Request a hospital-wide archive. Another authorised person must approve. Only the requester can retrieve it within 15 minutes of approval. Use a secure encrypted destination.',
  steps: [
    a(
      'Request archive',
      'new',
      'requested',
      staff,
      { purpose: 'note', recipient: 'text' },
      (_, f, u) => ({ requestedBy: u.id }),
    ),
    a(
      'Approve archive',
      'requested',
      'approved',
      staff,
      { identityVerified: ['Verified'], destinationEncrypted: ['Confirmed'] },
      (d, f, u, t) => {
        check(d.requestedBy !== u.id, 'Independent approval required')
        return { expires: t + 900000 }
      },
    ),
    a('Revoke archive', 'approved|requested', 'revoked', staff, {
      reason: 'note',
    }),
    a('Download archive', 'approved', 'generated', staff, {}, (d, f, u, t) =>
      check(
        d.requestedBy === u.id && t < d.expires,
        'Requester only, within 15 minutes',
      ),
    ),
  ],
}
