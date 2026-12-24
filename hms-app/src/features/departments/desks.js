// These queues describe saved workflow states. They do not infer clinical urgency.
export const desks = {
  27: [
    'Blood bank',
    'Unit',
    'In quarantine',
    'quarantine|held',
    'Issue & bedside',
    'reserved|issue pending|issued|bedside pending',
    'Reactions',
    'critical',
  ],
  28: [
    'Mortuary',
    'Case',
    'In care',
    'stored',
    'Post-mortem',
    'post-mortem',
    'Awaiting release',
    'release pending',
  ],
  29: [
    'Clinical documents',
    'Document',
    'Birth & death',
    'birth draft|death draft',
    'Discharges',
    'discharge draft',
    'Referrals',
    'referral draft',
  ],
  30: [
    'Imaging',
    'Study',
    'Booked',
    'scheduled',
    'Awaiting report',
    'acquired',
    'Signed',
    'signed',
  ],
  31: [
    'ICU & maternity',
    'Chart',
    'ICU & fluids',
    'ICU|Fluid',
    'Maternity',
    'Antenatal|Newborn',
    'Closed shifts',
    'closed',
  ],
  32: [
    'NHIA claims',
    'Claim',
    'Ready to batch',
    'authorised',
    'Submitted',
    'submitted',
    'Rejected',
    'rejected',
  ],
  33: [
    'Public health',
    'Return',
    'In preparation',
    'draft',
    'Reconciled',
    'reconciled',
    'Notify now',
    'urgent',
  ],
  34: [
    'Rota & attendance',
    'Shift',
    'On rota',
    'scheduled',
    'Leave requests',
    'pending',
    'Clocked in',
    'present',
  ],
  35: [
    'Equipment & supplies',
    'Log',
    'Repair & testing',
    'isolated|testing',
    'Low oxygen',
    'low oxygen',
    'Sterile holds',
    'held',
  ],
  36: [
    'Incidents & complaints',
    'Case',
    'Open',
    'open',
    'Investigating',
    'investigating',
    'Action due',
    'action due',
  ],
  37: [
    'Specialist care',
    'Form',
    'For review',
    'draft',
    'Reviewed',
    'reviewed',
  ],
  38: [
    'Staff support',
    'Ticket',
    'Waiting',
    'waiting|reopened',
    'Answered',
    'answered',
    'Closed',
    'closed',
  ],
  39: [
    'Data export',
    'Archive',
    'Approval needed',
    'requested',
    'Approved',
    'approved',
    'Generated',
    'generated',
  ],
}
export function queues(id, rows) {
  const [, , ...pairs] = desks[id]
  const groups = [{ title: 'All records', rows }]
  for (let i = 0; i < pairs.length; i += 2) {
    groups.push({
      title: pairs[i],
      rows: rows.filter((r) => pairs[i + 1].split('|').includes(r.status)),
    })
  }
  if (id === 28) groups.push({ title: 'On hold', rows: rows.filter(r => r.data?.holdActive) })
  return groups
}
export const workSteps = (mod, record) =>
  mod.steps.filter((s) => s.from.includes(record?.status || 'new'))
export const titleFor = (row) =>
  row.data.asset ||
  row.data.specialty ||
  row.data.modality ||
  row.data.chart ||
  row.data.area ||
  row.data.type ||
  row.history[0]?.action ||
  row.ref
