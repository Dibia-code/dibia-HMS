// Sentence completion for clinical notes. Suggests the rest of a phrase the doctor has started,
// from a phrase bank in common Nigerian clinical wording plus the doctor's own signed sentences
// (kept in this browser). Nothing leaves the device. Plain JS so it can be tested.

const BANK = {
  presentingComplaint: [
    'Fever of 3 days duration', 'Headache of 2 days duration', 'Cough of 1 week duration', 'Abdominal pain of 2 days duration',
    'Vomiting of 1 day duration', 'Diarrhoea of 2 days duration', 'Body weakness of 1 week duration', 'Difficulty in breathing of 2 days duration',
    'Chest pain of 1 day duration', 'Leg swelling of 2 weeks duration', 'Painful micturition of 3 days duration', 'Vaginal discharge of 1 week duration',
    'Bleeding per vaginam', 'Loss of appetite', 'Yellowness of the eyes', 'Bone pains of 2 days duration', 'Dizziness of 1 week duration',
    'Swelling in the groin of 6 months duration', 'Right lower abdominal pain of 1 day duration',
  ],
  history: [
    'Was apparently well until', 'Fever was high grade, intermittent, associated with chills and rigors', 'Fever was low grade and continuous',
    'No history of vomiting', 'No history of diarrhoea', 'No history of cough', 'No history of urinary symptoms', 'No history of loss of consciousness',
    'No history of neck stiffness', 'No history of convulsion', 'No history of bleeding from any site', 'No history of contact with a person with chronic cough',
    'Has taken paracetamol with minimal relief', 'Has taken over-the-counter antimalarials with no relief', 'Pain is colicky and non-radiating',
    'Pain started around the umbilicus and later moved to the right iliac fossa', 'Pain is aggravated by movement and relieved by rest',
    'Associated with nausea and vomiting', 'Associated with loss of appetite', 'Symptoms have progressively worsened', 'No other complaints',
  ],
  drugAllergyHistory: [
    'No known drug allergies', 'Not on any regular medication', 'Takes herbal concoctions occasionally', 'Allergic to penicillin (rash)',
    'Allergic to sulfonamides', 'On antihypertensives:', 'On oral hypoglycaemic agents:',
  ],
  pastMedicalSurgicalHistory: [
    'Not a known hypertensive, diabetic, asthmatic or sickle cell patient', 'Known hypertensive for', 'Known diabetic for',
    'No previous surgery', 'No previous blood transfusion', 'Previous surgery:', 'Last hospital admission was',
  ],
  familySocialHistory: [
    'Married with', 'Single, lives with', 'Trader', 'Civil servant', 'Student', 'Farmer', 'Artisan',
    'Does not take alcohol or smoke cigarettes', 'Takes alcohol occasionally', 'Smokes', 'Lives in a',
    'No family history of hypertension, diabetes or sickle cell disease', 'Family history of hypertension', 'Family history of diabetes',
    'Sleeps under an insecticide-treated net', 'Water source is borehole', 'Water source is sachet water',
  ],
  examination: [
    'Conscious, alert, not pale, anicteric, acyanosed, afebrile to touch, not dehydrated, no pedal oedema', 'Febrile to touch',
    'Mildly pale', 'Moderately dehydrated', 'Chest is clinically clear', 'Vesicular breath sounds with no added sounds',
    'Heart sounds 1 and 2 heard, no murmur', 'Pulse is regular and of full volume', 'Abdomen is full, moves with respiration, soft and non-tender',
    'Tenderness in the right iliac fossa', 'Rebound tenderness and guarding in the right iliac fossa', 'No organomegaly',
    'Bowel sounds present and normal', 'Fully conscious, no neck stiffness, no focal neurological deficit', 'Kernig\'s sign negative',
    'Fundal height corresponds to gestational age', 'Fetal heart rate heard and regular',
  ],
  diagnosis: [
    'Uncomplicated malaria', 'Severe malaria', 'To rule out typhoid fever', 'To rule out urinary tract infection', 'Acute appendicitis',
    'Differentials:', 'Sickle cell disease in vaso-occlusive crisis', 'Hypertension, poorly controlled', 'Type 2 diabetes mellitus, poorly controlled',
  ],
  plan: [
    'FBC, MP and urinalysis', 'Malaria parasite test', 'Widal test', 'Urine microscopy, culture and sensitivity', 'Electrolytes, urea and creatinine',
    'Random blood sugar', 'Commence', 'Tab paracetamol 1 g 8-hourly for 3 days', 'Tab artemether-lumefantrine 80/480 mg twice daily for 3 days',
    'Encourage oral fluids', 'Review in 1 week with results', 'Return immediately if symptoms worsen', 'Counselled on', 'Admit for observation',
    'IV fluids', 'Continue current management', 'Discharge home on', 'Review in clinic in 2 weeks', 'Repeat FBC', 'Encourage ambulation',
    'Change dressing', 'Inform the doctor if',
  ],
  roundReason: ['Routine ward round review', 'Review of investigation results', 'Post-operative review, day', 'Review at the request of nursing staff'],
  assessment: ['Clinically improving', 'Clinically stable', 'Not improving', 'Deteriorating', 'Responding to treatment', 'Fit for discharge'],
  findings: [
    'Inflamed, non-perforated appendix', 'Perforated appendix with pus in the pelvis', 'Bowel loops are healthy', 'No other abnormality found',
    'Indirect inguinal hernia with viable contents', 'Multiple intramural fibroids', 'Clear liquor', 'Meconium-stained liquor',
  ],
  complications: ['None', 'No intraoperative complications'],
  sutures: ['Vicryl 2/0 to fascia', 'Vicryl 2/0 to linea alba', 'Nylon 3/0 to skin', 'Subcuticular Monocryl 3/0 to skin', 'Chromic catgut 2/0'],
  postOp: [
    'Vitals half-hourly for 2 hours, then 4-hourly', 'Nil by mouth until bowel sounds return', 'IV fluids', 'Analgesia as charted',
    'IV antibiotics', 'Mobilise from day 1', 'Check the wound on day 3', 'Remove stitches on day 7', 'Monitor urine output',
  ],
}

const GENERAL = ['No history of', 'Associated with', 'Not associated with', 'On examination', 'Patient was counselled', 'Review in']

// Which bank each note field draws from.
const FIELD_BANK = {
  presentingComplaint: 'presentingComplaint', reason: 'roundReason',
  historyOfPresentingComplaint: 'history', history: 'history',
  drugAllergyHistory: 'drugAllergyHistory', pastMedicalSurgicalHistory: 'pastMedicalSurgicalHistory', familySocialHistory: 'familySocialHistory',
  examination: 'examination', exam: 'examination', observations: 'examination',
  diagnosis: 'diagnosis', workingDiagnosis: 'diagnosis', finalDiagnosis: 'diagnosis',
  treatmentPlan: 'plan', plan: 'plan', assessment: 'assessment',
  findings: 'findings', complications: 'complications', sutures: 'sutures', postOp: 'postOp',
}

export function phrasesFor(field) {
  return BANK[FIELD_BANK[field]] || []
}

// The rest of a phrase the user has started typing, or null.
// Works mid-sentence: "Fever for 3 days, no hist" suggests "ory of vomiting".
export function suggestCompletion(text, field, learned = []) {
  const value = String(text || '')
  if (!value.trim()) return null
  const pool = [...learned, ...phrasesFor(field), ...GENERAL]
  const sentenceCut = Math.max(value.lastIndexOf('.'), value.lastIndexOf('\n'), value.lastIndexOf(';'))
  const sentence = value.slice(sentenceCut + 1).replace(/^\s+/, '')
  // Try the whole sentence, then shorter tails starting at each word (so it works after commas too).
  const starts = [0]
  for (let i = 1; i < sentence.length; i += 1) if (/[\s,]/.test(sentence[i - 1]) && !/[\s,]/.test(sentence[i])) starts.push(i)
  for (const start of starts) {
    const tail = sentence.slice(start)
    if (tail.length < 3) break
    const lower = tail.toLowerCase()
    const hit = pool.find((phrase) => phrase.length > tail.length && phrase.toLowerCase().startsWith(lower))
    if (hit) return hit.slice(tail.length)
  }
  return null
}

// Sentences worth remembering from a signed note (for that doctor's own suggestions).
export function sentencesToLearn(text) {
  return String(text || '').split(/[\n.;]+/).map((s) => s.trim()).filter((s) => s.length >= 12 && s.length <= 160)
}

const storeKey = (userId, field) => `dibia.phrases.${userId}.${FIELD_BANK[field] || field}`

export function learnedPhrases(userId, field) {
  try { return JSON.parse(localStorage.getItem(storeKey(userId, field)) || '[]') } catch { return [] }
}

export function rememberPhrases(userId, fields = {}) {
  try {
    for (const [field, text] of Object.entries(fields)) {
      if (typeof text !== 'string' || !FIELD_BANK[field]) continue
      const fresh = sentencesToLearn(text)
      if (!fresh.length) continue
      const existing = learnedPhrases(userId, field)
      const merged = [...fresh, ...existing.filter((s) => !fresh.includes(s))].slice(0, 150)
      localStorage.setItem(storeKey(userId, field), JSON.stringify(merged))
    }
  } catch { /* storage full or blocked: suggestions still work from the bank */ }
}
