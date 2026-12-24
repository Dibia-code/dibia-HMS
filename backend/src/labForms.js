// Department request and result forms for Diagnostics.
//
// Each service in lib/diagnostics.js names a `form` (department) and, for
// tabulated tests, a list of `fields`. Reference ranges are common adult
// textbook values for the demo; each facility must confirm its own ranges
// (analyser, method, population) before live use.

const opt = (...values) => values

// Request details asked for on top of the common ones (urgency, clinical
// details, provisional diagnosis, referring clinician or facility).
const REQUEST_FIELDS = {
  haematology: [
    { key: 'specimen', label: 'Specimen', options: opt('EDTA whole blood', 'Citrated blood', 'Capillary blood'), required: true },
    { key: 'transfusion', label: 'Transfusion in the last 3 months', options: opt('No', 'Yes', 'Not known') },
  ],
  chemistry: [
    { key: 'specimen', label: 'Specimen', options: opt('Serum', 'Plasma (fluoride)', 'Plasma (lithium heparin)', '24-hour urine'), required: true },
    { key: 'fasting', label: 'Fasting status', options: opt('Fasting (8 hours or more)', 'Random / not fasting'), required: true },
    { key: 'drugs', label: 'Current drugs that affect results', placeholder: 'e.g. diuretics, ACE inhibitors' },
  ],
  microbiology: [
    { key: 'specimen', label: 'Specimen', options: opt('Urine (midstream)', 'Urine (catheter)', 'High vaginal swab', 'Endocervical swab', 'Urethral swab', 'Wound swab', 'Ear swab', 'Throat swab', 'Sputum', 'Stool', 'Blood culture', 'CSF', 'Aspirate / pus', 'Semen'), required: true },
    { key: 'site', label: 'Site or side', placeholder: 'e.g. left foot ulcer' },
    { key: 'antibiotics', label: 'Antibiotics in the last 2 weeks', placeholder: 'Name and dates, or none', required: true },
  ],
  serology: [
    { key: 'specimen', label: 'Specimen', options: opt('Serum', 'Whole blood', 'Urine'), required: true },
    { key: 'counselling', label: 'Pre-test counselling and consent (for HIV)', options: opt('Not applicable', 'Done and consented') },
  ],
  parasitology: [
    { key: 'specimen', label: 'Specimen', options: opt('Thick and thin blood film', 'Stool', 'Urine (terminal)', 'Skin snip'), required: true },
    { key: 'antimalarials', label: 'Antimalarials in the last 2 weeks', placeholder: 'Name and dates, or none' },
  ],
  urinalysis: [
    { key: 'specimen', label: 'Collection', options: opt('Midstream, clean catch', 'Catheter', 'Early morning', 'Random'), required: true },
    { key: 'lmp', label: 'LMP (women of reproductive age)', type: 'date' },
  ],
  histopathology: [
    { key: 'specimen', label: 'Specimen and site', placeholder: 'e.g. right breast lump, excision', required: true },
    { key: 'operation', label: 'Nature of operation', options: opt('Excision biopsy', 'Incision biopsy', 'Core / Tru-cut biopsy', 'Curettage', 'Resection', 'Fine needle aspiration'), required: true },
    { key: 'findings', label: 'Operative and clinical findings', multiline: true, required: true },
    { key: 'fixative', label: 'Fixative', options: opt('10% formalin', 'Fresh / unfixed', 'Alcohol (cytology)') },
    { key: 'previous', label: 'Previous biopsy number, if any' },
  ],
  radiology: [
    { key: 'region', label: 'Part of the body and views', placeholder: 'e.g. chest PA; abdomen and pelvis', required: true },
    { key: 'mobility', label: 'Mobility (optional)', options: opt('Walking', 'Chair', 'Trolley', 'Theatre portable', 'Ward portable') },
    { key: 'operation', label: 'Has there been an operation?', placeholder: 'No, or the operation and date' },
    { key: 'previousXray', label: 'Previous X-ray number, if any' },
    { key: 'pregnancy', label: 'Pregnancy status (women 12–50)', options: opt('Not applicable', 'Not pregnant', 'Possibly pregnant', 'Pregnant'), required: true },
    { key: 'lmp', label: 'LMP', type: 'date' },
    { key: 'contrast', label: 'Contrast safety (CT/MRI)', placeholder: 'Contrast allergy, creatinine/eGFR, metal implants' },
  ],
  cardiology: [
    { key: 'indication', label: 'Indication', options: opt('Chest pain', 'Palpitations', 'Syncope', 'Hypertension review', 'Heart failure / oedema', 'Murmur', 'Pre-operative', 'Follow-up'), required: true },
    { key: 'drugs', label: 'Current cardiac drugs', placeholder: 'e.g. digoxin, beta blocker' },
  ],
  physiotherapy: [
    { key: 'diagnosisType', label: 'Diagnosis type (if stated)', options: opt('Provisional', 'Actual (confirmed)') },
    { key: 'history', label: 'Relevant history (if supplied)', multiline: true },
    { key: 'precautions', label: 'Precautions (if supplied)', placeholder: 'e.g. no weight bearing left leg; BP above 180/110'  },
    { key: 'mobility', label: 'Mobility (optional)', options: opt('Ambulatory', 'Wheelchair', 'Stretcher') },
    { key: 'xrayNo', label: 'Existing X-ray number (if supplied)' },
  ],
}

export const FORM_LABELS = {
  haematology: 'Haematology', chemistry: 'Chemical pathology', microbiology: 'Microbiology',
  serology: 'Serology and immunology', parasitology: 'Parasitology', urinalysis: 'Urinalysis',
  histopathology: 'Histopathology', radiology: 'Radiology', cardiology: 'Cardiology', physiotherapy: 'Physiotherapy',
}

// Result layouts per department.
const DIPSTICK = [
  { name: 'Colour', options: opt('Pale yellow', 'Yellow', 'Amber', 'Red / brown', 'Other') },
  { name: 'Appearance', options: opt('Clear', 'Slightly turbid', 'Turbid') },
  { name: 'pH', unit: '', low: 4.5, high: 8 },
  { name: 'Specific gravity', unit: '', low: 1.005, high: 1.03 },
  { name: 'Protein', options: opt('Negative', 'Trace', '+', '++', '+++'), normal: 'Negative' },
  { name: 'Glucose', options: opt('Negative', 'Trace', '+', '++', '+++'), normal: 'Negative' },
  { name: 'Ketones', options: opt('Negative', 'Trace', '+', '++', '+++'), normal: 'Negative' },
  { name: 'Blood', options: opt('Negative', 'Trace', '+', '++', '+++'), normal: 'Negative' },
  { name: 'Nitrite', options: opt('Negative', 'Positive'), normal: 'Negative' },
  { name: 'Leucocytes', options: opt('Negative', 'Trace', '+', '++', '+++'), normal: 'Negative' },
  { name: 'Bilirubin', options: opt('Negative', '+', '++', '+++'), normal: 'Negative' },
  { name: 'Urobilinogen', options: opt('Normal', 'Increased'), normal: 'Normal' },
  { name: 'Ascorbic acid', options: opt('Negative', '+', '++'), normal: 'Negative', optional: true },
]

export const MICRO_ANTIBIOTICS = ['Amoxicillin-clavulanate', 'Ceftriaxone', 'Cefuroxime', 'Ciprofloxacin', 'Levofloxacin', 'Gentamicin', 'Nitrofurantoin', 'Cotrimoxazole', 'Azithromycin', 'Meropenem', 'Clindamycin', 'Vancomycin']

const MICRO_FIELDS = [
  { key: 'macroscopy', label: 'Macroscopy', placeholder: 'e.g. turbid, straw coloured' },
  { key: 'microscopy', label: 'Microscopy', placeholder: 'Pus cells /hpf, red cells, epithelial cells, casts, yeast, T. vaginalis' },
  { key: 'gram', label: 'Gram stain', placeholder: 'e.g. Gram-negative rods seen' },
  { key: 'wetPrep', label: 'Wet prep (HVS)', placeholder: 'Pus cells, epithelial cells, T. vaginalis, yeast cells' },
  { key: 'culture', label: 'Culture', options: opt('No growth after 48 hours', 'Growth of', 'Mixed growth (likely contamination)', 'Insignificant growth'), required: true },
  { key: 'organism', label: 'Organism isolated', placeholder: 'e.g. Escherichia coli' },
  { key: 'count', label: 'Colony count', placeholder: 'e.g. >10⁵ CFU/ml' },
]

const NARRATIVE = {
  histopathology: [
    { key: 'macroscopy', label: 'Macroscopy (gross description)', required: true },
    { key: 'microscopy', label: 'Microscopy', required: true },
    { key: 'diagnosis', label: 'Diagnosis', required: true },
  ],
  radiology: [
    { key: 'technique', label: 'Technique', placeholder: 'e.g. PA erect chest radiograph' },
    { key: 'exposures', label: 'Exposures (view, kV, mAs)', placeholder: 'e.g. PA 70 kV 10 mAs; lateral 85 kV 20 mAs', short: true },
    { key: 'films', label: 'Films used', placeholder: 'e.g. 1 × 43×35, 1 × 35×35', short: true },
    { key: 'injection', label: 'Contrast injection and film times', placeholder: 'Only for contrast studies' },
    { key: 'findings', label: 'Findings', required: true },
    { key: 'impression', label: 'Impression', required: true },
  ],
  echo: [
    { key: 'ef', label: 'LV ejection fraction (%)', short: true, required: true },
    { key: 'chambers', label: 'Chambers and wall motion', required: true },
    { key: 'valves', label: 'Valves', required: true },
    { key: 'findings', label: 'Other findings (pericardium, IVC, pressures)' },
    { key: 'impression', label: 'Impression', required: true },
  ],
  physiotherapy: [
    { key: 'assessment', label: 'Assessment', required: true },
    { key: 'treatment', label: 'Treatment given', required: true },
    { key: 'plan', label: 'Plan and home exercises', required: true },
    { key: 'nextAppointment', label: 'Next appointment', short: true },
  ],
  cardiology: [
    { key: 'rate', label: 'Rate (bpm)', short: true, required: true },
    { key: 'rhythm', label: 'Rhythm', short: true, required: true },
    { key: 'axis', label: 'Axis', short: true },
    { key: 'pr', label: 'PR (ms)', short: true },
    { key: 'qrs', label: 'QRS (ms)', short: true },
    { key: 'qtc', label: 'QTc (ms)', short: true },
    { key: 'findings', label: 'Findings', required: true },
    { key: 'impression', label: 'Interpretation', required: true },
  ],
}

export function requestFields(service) {
  const fields = REQUEST_FIELDS[serviceForm(service)] || []
  return isXray(service) ? [...fields, { key: 'xrayNo', label: 'X-ray number', placeholder: 'Automatic unless supplied on the referral' }] : fields
}

// Older catalogue rows (and admin-added services) carry only `area`/`kind`.
export function serviceForm(service) {
  if (service?.form && FORM_LABELS[service.form]) return service.form
  const area = (service?.area || '').toLowerCase()
  if (area.includes('haemat')) return 'haematology'
  if (area.includes('chem')) return 'chemistry'
  if (area.includes('micro')) return 'microbiology'
  if (area.includes('sero') || area.includes('immun')) return 'serology'
  if (area.includes('parasit')) return 'parasitology'
  if (area.includes('urin')) return 'urinalysis'
  if (area.includes('patholog') || service?.kind === 'pathology') return 'histopathology'
  if (area.includes('cardi')) return 'cardiology'
  if (area.includes('physio')) return 'physiotherapy'
  if (service?.kind === 'study') return 'radiology'
  return 'chemistry'
}

// What the result form looks like for a service.
export function resultLayout(service) {
  const form = serviceForm(service)
  if (form === 'microbiology') return { type: 'microbiology', fields: MICRO_FIELDS }
  if (form === 'urinalysis') return { type: 'table', rows: service.fields?.length ? service.fields : DIPSTICK, extra: [{ key: 'microscopy', label: 'Urine microscopy', placeholder: 'Pus cells, RBC, casts, epithelial cells, crystals, others' }] }
  if (service.narrative && NARRATIVE[service.narrative]) return { type: 'narrative', fields: NARRATIVE[service.narrative] }
  if (NARRATIVE[form]) return { type: 'narrative', fields: NARRATIVE[form] }
  if (form === 'haematology' && (service.fields || []).length > 3) return { type: 'table', rows: service.fields, extra: [{ key: 'film', label: 'Blood film morphology (if examined)', placeholder: 'Red cells, white cells and platelets' }] }
  const rows = service.fields?.length ? service.fields : (service.components || []).map((name) => ({ name }))
  return { type: 'table', rows }
}

function rangeFor(row, sex) {
  const low = sex && row[`low_${sex}`] != null ? row[`low_${sex}`] : row.low
  const high = sex && row[`high_${sex}`] != null ? row[`high_${sex}`] : row.high
  return { low, high }
}

export function referenceText(row, sex) {
  if (row.options) return row.normal || ''
  const { low, high } = rangeFor(row, sex)
  if (low == null && high == null) return row.range || ''
  if (low == null && high===0) return "0"
  if (low == null) return `< ${high}`
  if (high == null) return `> ${low}`
  return `${low} – ${high}`
}

// H / L for numbers outside range; "Abnormal" for a choice other than normal.
export function flagValue(row, value, sex) {
  const text = String(value ?? '').trim()
  if (!text) return ''
  if (row.options) return row.normal && text !== row.normal ? 'Abnormal' : ''
  const n = Number(text.replace(/,/g, ''))
  if (!Number.isFinite(n)) return ''
  const lower = row.criticalLow ?? (row.name==='Haemoglobin' && row.unit==='g/dL' ? 7 : null)
  if ((lower!=null && n<lower) || (row.criticalHigh!=null && n>row.criticalHigh)) return 'CRITICAL'
  const { low, high } = rangeFor(row, sex)
  if (low != null && n < low) return 'L'
  if (high != null && n > high) return 'H'
  return ''
}

// Every field the report needs before it can go for review.
export function reportComplete(service, report = {}) {
  const layout = resultLayout(service)
  if (service.id==='fbc') {
    const present=name=>/^\d+(\.\d+)?$/.test(String(report.values?.[name]?.value??'').trim())
    return present('White cell count') && present('Platelets') && (present('Haemoglobin') || present('PCV'))
  }
  if (layout.type === 'table') return layout.rows.length > 0 && layout.rows.every((row) => row.optional || String(report.values?.[row.name]?.value ?? '').trim())
  if (layout.type === 'microbiology') {
    if (!report.culture?.trim()) return false
    if (report.culture === 'Growth of') return Boolean(report.organism?.trim()) && Object.values(report.sensitivity || {}).some(Boolean)
    return true
  }
  return layout.fields.filter((f) => f.required).every((f) => String(report[f.key] ?? '').trim())
}

// Request details that must be filled in before the order is sent.
export function missingRequestDetails(service, details = {}) {
  return requestFields(service).filter((f) => f.required && !String(details[f.key] ?? '').trim()).map((f) => f.label)
}

export function ageFrom(dob, now = new Date()) {
  if (!dob) return ''
  const d = new Date(dob)
  if (Number.isNaN(d.getTime())) return ''
  let years = now.getFullYear() - d.getFullYear()
  const m = now.getMonth() - d.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) years -= 1
  return years >= 0 ? years : ''
}

export function criticalStatus(order,now=Date.now()) {
  const release=order.releases?.at(-1)
  if (!release) return null
  const rows=resultLayout(order.service).rows || []
  const names=rows.filter(row=>flagValue(row,release.report?.values?.[row.name]?.value)==='CRITICAL').map(row=>row.name)
  if (!names.length) return null
  const acknowledged=order.notifications?.some(n=>n.version===order.releases.length && n.acknowledgement?.trim()) || false
  const overdue=!acknowledged && now-Date.parse(release.releasedAt)>=(order.service.escalationMinutes || 30)*60000
  return {names,acknowledged,overdue}
}

export const manualFilm = ['Blasts','Promyelocytes','Myelocytes','Metamyelocytes','Bands','Nucleated red cells','Prolymphocytes','Promonocytes']
export function differentialWarning(values={}) {
  const cells=['Neutrophils','Lymphocytes','Monocytes','Eosinophils','Basophils',...manualFilm.filter(name=>name!=='Nucleated red cells')]
  const entries=cells.map(name=>String(values[name]?.value??'').trim()).filter(Boolean)
  if(!entries.length)return ''
  const total=entries.reduce((sum,v)=>sum+Number(v),0)
  if(entries.some(v=>!Number.isFinite(Number(v)) || Number(v)<0 || Number(v)>100))return 'Check differential percentages.'
  return Math.abs(total-100)>1 ? 'Differential totals '+Number(total.toFixed(2))+'%. Check for missing or duplicated cells.' : ''
}


// A stable, offline-friendly study reference. The full order ID remains the database key.
export function isXray(service) {
  return serviceForm(service) === 'radiology' &&
    (service.id === 'cxr' || /\b(x[ -]?ray|radiograph)\b/i.test(service.name || ''))
}

export function studyNumber(service, id, supplied, source) {
  if (!isXray(service)) return ''
  if (source !== 'clinical' && supplied?.trim()) return supplied.trim()
  return 'XR-' + id.split(':')[0].replaceAll('-', '').slice(0, 12).toUpperCase() + '-' + service.id.toUpperCase()
}
