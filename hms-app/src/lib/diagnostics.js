import { reportComplete } from './labForms.js'

const f = (name, unit, low, high, extra = {}) => ({ name, unit, low, high, ...extra })
const withComponents = (service) => ({ ...service, components: service.fields ? service.fields.map((row) => row.name) : service.components })

// Prices are integer kobo. `form` picks the department request and result
// form in lib/labForms.js; `fields` are the tabulated result rows.
export const diagnosticServices = [
  { id: 'fbc', name: 'Full blood count', synonyms: 'FBC CBC complete blood count haemogram', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 500000, turnaroundMinutes: 120, fields: [
    f('Haemoglobin', 'g/dL', 12, 17, { low_male: 13, high_male: 17, low_female: 12, high_female: 15.5 }),
    f('PCV', '%', 36, 50, { low_male: 40, high_male: 50, low_female: 36, high_female: 46 }),
    f('White cell count', '×10⁹/L', 4, 11),
    f('Neutrophils', '%', 40, 75),
    f('Lymphocytes', '%', 20, 45),
    f('Monocytes', '%', 2, 10),
    f('Eosinophils', '%', 1, 6),
    f('Platelets', '×10⁹/L', 150, 400),
    f('MCV', 'fL', 80, 100),
    f('ESR', 'mm/hr', 0, 20),
  ] },
  { id: 'pcv', name: 'Packed cell volume', synonyms: 'PCV haematocrit HCT', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 150000, turnaroundMinutes: 30, fields: [
    f('PCV', '%', 36, 50, { low_male: 40, high_male: 50, low_female: 36, high_female: 46 }),
  ] },
  { id: 'genotype', name: 'Haemoglobin genotype and blood group', synonyms: 'genotype blood group ABO Rhesus', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 300000, turnaroundMinutes: 120, fields: [
    { name: 'Haemoglobin genotype', options: ['AA', 'AS', 'AC', 'SS', 'SC', 'CC'] },
    { name: 'Blood group', options: ['A', 'B', 'AB', 'O'] },
    { name: 'Rhesus D', options: ['Positive', 'Negative'] },
  ] },
  { id: 'uec', name: 'Urea, electrolytes and creatinine', synonyms: 'UEC E/U/Cr EUCr renal panel kidney function', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 850000, turnaroundMinutes: 180, fields: [
    f('Sodium', 'mmol/L', 135, 145),
    f('Potassium', 'mmol/L', 3.5, 5.1),
    f('Chloride', 'mmol/L', 98, 107),
    f('Bicarbonate', 'mmol/L', 22, 29),
    f('Urea', 'mmol/L', 2.5, 7.1),
    f('Creatinine', 'µmol/L', 53, 115, { low_female: 44, high_female: 97 }),
  ] },
  { id: 'lft', name: 'Liver function tests', synonyms: 'LFT liver panel bilirubin', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 900000, turnaroundMinutes: 180, fields: [
    f('Total bilirubin', 'µmol/L', 3, 21),
    f('Conjugated bilirubin', 'µmol/L', 0, 5),
    f('ALT', 'U/L', 7, 56),
    f('AST', 'U/L', 10, 40),
    f('ALP', 'U/L', 44, 147),
    f('Total protein', 'g/L', 60, 83),
    f('Albumin', 'g/L', 35, 50),
  ] },
  { id: 'fbs', name: 'Blood glucose (fasting or random)', synonyms: 'FBS RBS sugar glucose', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 200000, turnaroundMinutes: 30, fields: [
    f('Glucose', 'mmol/L', 3.9, 5.5, { range: '3.9 – 5.5 fasting; < 7.8 random' }),
  ] },
  { id: 'lipid', name: 'Lipid profile', synonyms: 'cholesterol triglycerides HDL LDL', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 1000000, turnaroundMinutes: 240, fields: [
    f('Total cholesterol', 'mmol/L', null, 5.2),
    f('Triglycerides', 'mmol/L', null, 1.7),
    f('HDL cholesterol', 'mmol/L', 1.0, null),
    f('LDL cholesterol', 'mmol/L', null, 3.4),
  ] },
  { id: 'hba1c', name: 'HbA1c', synonyms: 'glycated haemoglobin A1c diabetes', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 900000, turnaroundMinutes: 240, fields: [
    f('HbA1c', '%', 4, 5.6),
  ] },
  { id: 'culture', name: 'Urine microscopy, culture and sensitivity', synonyms: 'MCS C&S urine culture', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 650000, turnaroundMinutes: 2880 },
  { id: 'swab_mcs', name: 'Swab microscopy, culture and sensitivity', synonyms: 'HVS wound swab ear swab MCS', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 700000, turnaroundMinutes: 2880 },
  { id: 'stool_mcs', name: 'Stool microscopy and culture', synonyms: 'stool MCS ova cysts', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 600000, turnaroundMinutes: 2880 },
  { id: 'mp', name: 'Malaria parasite (blood film)', synonyms: 'MP malaria smear thick film', area: 'Parasitology', form: 'parasitology', kind: 'specimen', priceKobo: 150000, turnaroundMinutes: 45, fields: [
    { name: 'Malaria parasite', options: ['Not seen', 'Seen'], normal: 'Not seen' },
    { name: 'Species', options: ['Not applicable', 'P. falciparum', 'P. malariae', 'P. ovale', 'P. vivax', 'Mixed'], normal: 'Not applicable' },
    { name: 'Density', options: ['Not applicable', '+ (1–10 per 100 fields)', '++ (11–100 per 100 fields)', '+++ (1–10 per field)', '++++ (>10 per field)'], normal: 'Not applicable' },
  ] },
  { id: 'widal', name: 'Widal test', synonyms: 'typhoid salmonella', area: 'Serology and immunology', form: 'serology', kind: 'specimen', priceKobo: 200000, turnaroundMinutes: 60, fields: [
    { name: 'S. typhi O', options: ['< 1:80', '1:80', '1:160', '1:320'], normal: '< 1:80' },
    { name: 'S. typhi H', options: ['< 1:80', '1:80', '1:160', '1:320'], normal: '< 1:80' },
    { name: 'S. paratyphi AO', options: ['< 1:80', '1:80', '1:160', '1:320'], normal: '< 1:80' },
    { name: 'S. paratyphi BO', options: ['< 1:80', '1:80', '1:160', '1:320'], normal: '< 1:80' },
  ] },
  { id: 'hbsag', name: 'Hepatitis B surface antigen', synonyms: 'HBsAg hepatitis', area: 'Serology and immunology', form: 'serology', kind: 'specimen', priceKobo: 400000, turnaroundMinutes: 60, fields: [
    { name: 'HBsAg', options: ['Non-reactive', 'Reactive'], normal: 'Non-reactive' },
  ] },
  { id: 'hiv', name: 'HIV 1 and 2 screening', synonyms: 'HIV retroviral RVS', area: 'Serology and immunology', form: 'serology', kind: 'specimen', priceKobo: 300000, turnaroundMinutes: 60, fields: [
    { name: 'HIV 1/2 antibody', options: ['Non-reactive', 'Reactive', 'Indeterminate'], normal: 'Non-reactive' },
  ] },
  { id: 'hcg', name: 'Pregnancy test (urine hCG)', synonyms: 'PT pregnancy hCG', area: 'Serology and immunology', form: 'serology', kind: 'specimen', priceKobo: 150000, turnaroundMinutes: 30, fields: [
    { name: 'Urine hCG', options: ['Negative', 'Positive'] },
  ] },
  { id: 'urine', name: 'Urinalysis', synonyms: 'dipstick urine routine', area: 'Urinalysis', form: 'urinalysis', kind: 'specimen', priceKobo: 300000, turnaroundMinutes: 30 },
  { id: 'histology', name: 'Histopathology', synonyms: 'biopsy tissue', area: 'Pathology', form: 'histopathology', kind: 'pathology', priceKobo: 1500000, turnaroundMinutes: 10080 },
  { id: 'cxr', name: 'Chest X-ray', synonyms: 'CXR chest radiograph', area: 'Radiology', form: 'radiology', kind: 'study', priceKobo: 1000000, turnaroundMinutes: 240 },
  { id: 'us', name: 'Abdominal ultrasound', synonyms: 'USS sonography scan', area: 'Radiology', form: 'radiology', kind: 'study', priceKobo: 1200000, turnaroundMinutes: 240 },
  { id: 'obs_us', name: 'Obstetric ultrasound', synonyms: 'pelvic scan pregnancy scan', area: 'Radiology', form: 'radiology', kind: 'study', priceKobo: 1000000, turnaroundMinutes: 240 },
  { id: 'ct', name: 'CT study', synonyms: 'computed tomography', area: 'Radiology', form: 'radiology', kind: 'study', priceKobo: 5000000 },
  { id: 'mri', name: 'MRI study', synonyms: 'magnetic resonance imaging', area: 'Radiology', form: 'radiology', kind: 'study', priceKobo: 7500000 },
  { id: 'ecg', name: '12-lead ECG', synonyms: 'EKG electrocardiogram', area: 'Cardiology', form: 'cardiology', kind: 'study', priceKobo: 800000, turnaroundMinutes: 60 },
].map(withComponents)

export const specimenBased = (order) => order.service.kind !== 'study'

export function diagnosticActions(order) {
  const actions = {
    ordered: specimenBased(order) ? { collect: 'Collect specimen' } : { arrive: 'Record arrival' },
    collected: { receive: 'Accession specimen', reject: 'Reject specimen' },
    received: { complete: 'Complete technical work', reject: 'Reject specimen' },
    rejected: { collect: 'Record recollection' },
    arrived: { complete: 'Complete study' },
    referred: { complete: 'Record referral report received' },
    completed: { draft: 'Save draft', review: 'Submit for review' },
    draft: { draft: 'Save draft', review: 'Submit for review' },
    review: { sign: 'Sign report', return: 'Return to draft' },
    signed: { release: 'Release report' },
    released: { amend: 'Start amendment' },
  }[order.status] || {}
  if (['ordered', 'received', 'arrived'].includes(order.status)) actions.refer = 'Refer out'
  if (['ordered', 'collected', 'rejected', 'arrived'].includes(order.status)) actions.route = 'Change location'
  if (['ordered', 'collected', 'received', 'rejected', 'arrived', 'referred'].includes(order.status)) actions.cancel = 'Cancel order'
  if (order.releases.length) actions.notify = 'Record critical notification'
  return actions
}

export function advanceDiagnostic(order, action, input, actor, at, sampleId) {
  if (!diagnosticActions(order)[action]) throw new Error('This action is unavailable for the current order.')
  const detail = input.detail?.trim()
  if (['reject', 'refer', 'amend', 'route', 'return', 'cancel', 'notify'].includes(action) && !detail) {
    throw new Error('Enter the required handoff details.')
  }
  const next = { ...order, updatedAt: at, revision: order.revision + 1 }
  const status = {
    collect: 'collected', receive: 'received', reject: 'rejected', arrive: 'arrived',
    complete: 'completed', refer: 'referred', draft: 'draft', review: 'review',
    cancel: 'cancelled', sign: 'signed', release: 'released', amend: 'draft', return: 'draft',
  }[action]
  next.status = status || order.status
  next.history = [...order.history, { action, detail, by: actor.userId, name: actor.name, at }]
  if (action === 'collect') next.specimenId = sampleId
  if (action === 'collect' || action === 'receive' || action === 'reject') {
    next.history.at(-1).specimenId = next.specimenId
  }
  if (action === 'receive') next.accessionId = order.specimenId
  if (action === 'collect') next.accessionId = null
  if (action === 'route') next.location = detail
  if (action === 'refer') next.referral = detail
  if (action === 'amend') {
    next.amendmentReason = detail
    next.signature = null
  }
  if (action === 'draft' || action === 'review') {
    const report = input.report
    if (action === 'review' && !reportComplete(order.service, report)) throw new Error('Complete all result fields before submitting.')
    next.report = report
  }
  if (action === 'notify') {
    const channel = input.channel?.trim()
    const acknowledgement = input.acknowledgement?.trim()
    if (!channel) throw new Error('Enter how the recipient was notified.')
    next.notifications = [...(order.notifications || []), {
      recipient: detail, channel, at, by: actor.userId, version: order.releases.length,
      acknowledgement: acknowledgement || null,
    }]
  }
  if (action === 'sign') next.signature = { name: actor.name, by: actor.userId, at }
  if (action === 'release') {
    next.releases = [...order.releases, {
      report: order.report, signature: order.signature, releasedAt: at, releasedBy: actor.userId,
      reason: order.amendmentReason,
    }]
  }
  return next
}
