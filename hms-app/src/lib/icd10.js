// Common diagnoses in Nigerian outpatient, ward, maternity and theatre practice, with WHO ICD-10 codes
// (the version NHIA and most HMOs ask for on claims). A starting list only: doctors can always type
// their own wording, and a hospital can extend this list. ICD-11 mapping can be added later.

export const ICD10 = [
  // Infections and fevers
  ['B54', 'Malaria, unspecified', 'malaria fever'],
  ['B50.9', 'Plasmodium falciparum malaria, unspecified', 'malaria falciparum uncomplicated'],
  ['B50.0', 'P. falciparum malaria with cerebral complications', 'severe malaria cerebral'],
  ['A01.0', 'Typhoid fever', 'typhoid enteric fever salmonella'],
  ['A09', 'Infectious gastroenteritis and colitis, unspecified', 'gastroenteritis diarrhoea diarrhea'],
  ['A00.9', 'Cholera, unspecified', 'cholera watery diarrhoea'],
  ['A03.9', 'Shigellosis, unspecified', 'dysentery bloody diarrhoea'],
  ['A06.0', 'Acute amoebic dysentery', 'amoebiasis dysentery'],
  ['A41.9', 'Sepsis, unspecified organism', 'sepsis septicaemia'],
  ['A16.2', 'Tuberculosis of lung, without mention of confirmation', 'tb tuberculosis ptb'],
  ['B24', 'Unspecified HIV disease', 'hiv retroviral rvd'],
  ['Z21', 'Asymptomatic HIV infection status', 'hiv positive asymptomatic'],
  ['A96.2', 'Lassa fever', 'lassa haemorrhagic fever'],
  ['A90', 'Dengue fever', 'dengue'],
  ['G03.9', 'Meningitis, unspecified', 'meningitis neck stiffness'],
  ['B16.9', 'Acute hepatitis B', 'hepatitis b hbv jaundice'],
  ['B18.1', 'Chronic viral hepatitis B', 'hepatitis b chronic hbv'],
  ['B05.9', 'Measles without complication', 'measles'],
  ['B01.9', 'Varicella without complication', 'chickenpox varicella'],
  ['B82.9', 'Intestinal parasitism, unspecified', 'worms helminthiasis'],
  ['B65.9', 'Schistosomiasis, unspecified', 'schistosomiasis bilharzia'],
  ['B86', 'Scabies', 'scabies itching'],
  ['B35.9', 'Dermatophytosis, unspecified', 'ringworm tinea fungal skin'],
  ['A35', 'Other tetanus', 'tetanus'],
  ['A54.9', 'Gonococcal infection, unspecified', 'gonorrhoea sti'],
  // Respiratory
  ['J06.9', 'Acute upper respiratory infection, unspecified', 'urti catarrh cold'],
  ['J02.9', 'Acute pharyngitis, unspecified', 'pharyngitis sore throat'],
  ['J03.9', 'Acute tonsillitis, unspecified', 'tonsillitis'],
  ['J01.9', 'Acute sinusitis, unspecified', 'sinusitis'],
  ['J20.9', 'Acute bronchitis, unspecified', 'bronchitis'],
  ['J21.9', 'Acute bronchiolitis, unspecified', 'bronchiolitis'],
  ['J18.9', 'Pneumonia, unspecified', 'pneumonia chest infection'],
  ['J45.9', 'Asthma, unspecified', 'asthma wheeze'],
  ['J44.9', 'Chronic obstructive pulmonary disease, unspecified', 'copd'],
  // Cardiovascular and metabolic
  ['I10', 'Essential (primary) hypertension', 'hypertension high blood pressure htn'],
  ['I11.9', 'Hypertensive heart disease without heart failure', 'hypertensive heart disease'],
  ['I50.9', 'Heart failure, unspecified', 'heart failure ccf'],
  ['I21.9', 'Acute myocardial infarction, unspecified', 'heart attack mi'],
  ['I64', 'Stroke, not specified as haemorrhage or infarction', 'stroke cva'],
  ['E11.9', 'Type 2 diabetes mellitus without complications', 'diabetes dm t2dm sugar'],
  ['E10.9', 'Type 1 diabetes mellitus without complications', 'diabetes t1dm'],
  ['E86', 'Volume depletion', 'dehydration'],
  ['E05.9', 'Thyrotoxicosis, unspecified', 'hyperthyroidism goitre'],
  ['E03.9', 'Hypothyroidism, unspecified', 'hypothyroidism'],
  ['E66.9', 'Obesity, unspecified', 'obesity'],
  ['E46', 'Unspecified protein-energy malnutrition', 'malnutrition'],
  ['E43', 'Unspecified severe protein-energy malnutrition', 'severe malnutrition sam kwashiorkor marasmus'],
  // Blood
  ['D57.0', 'Sickle-cell anaemia with crisis', 'sickle cell crisis vaso-occlusive scd'],
  ['D57.1', 'Sickle-cell disease without crisis', 'sickle cell disease scd'],
  ['D64.9', 'Anaemia, unspecified', 'anaemia anemia'],
  ['D50.9', 'Iron deficiency anaemia, unspecified', 'iron deficiency anaemia'],
  // Digestive and surgical
  ['K29.7', 'Gastritis, unspecified', 'gastritis dyspepsia ulcer'],
  ['K27.9', 'Peptic ulcer, unspecified', 'peptic ulcer pud'],
  ['K21.9', 'Gastro-oesophageal reflux disease without oesophagitis', 'gerd gord reflux heartburn'],
  ['K35.8', 'Acute appendicitis, other and unspecified', 'appendicitis'],
  ['K40.9', 'Unilateral inguinal hernia, without obstruction or gangrene', 'inguinal hernia'],
  ['K80.2', 'Calculus of gallbladder without cholecystitis', 'gallstones cholelithiasis'],
  ['K81.0', 'Acute cholecystitis', 'cholecystitis'],
  ['K56.6', 'Other and unspecified intestinal obstruction', 'intestinal obstruction'],
  ['K59.0', 'Constipation', 'constipation'],
  ['K92.2', 'Gastrointestinal haemorrhage, unspecified', 'gi bleed haematemesis melaena'],
  ['K74.6', 'Other and unspecified cirrhosis of liver', 'liver cirrhosis'],
  ['N40', 'Hyperplasia of prostate', 'bph enlarged prostate'],
  ['L03.9', 'Cellulitis, unspecified', 'cellulitis'],
  ['L02.9', 'Cutaneous abscess, furuncle and carbuncle, unspecified', 'abscess boil'],
  ['T14.1', 'Open wound of unspecified body region', 'wound laceration cut'],
  ['T14.2', 'Fracture of unspecified body region', 'fracture'],
  ['S06.0', 'Concussion', 'head injury concussion'],
  ['S72.0', 'Fracture of neck of femur', 'hip fracture femur'],
  ['T30.0', 'Burn of unspecified body region, unspecified degree', 'burn scald'],
  ['T63.0', 'Toxic effect of snake venom', 'snake bite envenomation'],
  // Kidney and urinary
  ['N39.0', 'Urinary tract infection, site not specified', 'uti urine infection'],
  ['N30.0', 'Acute cystitis', 'cystitis'],
  ['N10', 'Acute pyelonephritis', 'pyelonephritis'],
  ['N17.9', 'Acute kidney failure, unspecified', 'aki acute kidney injury'],
  ['N18.9', 'Chronic kidney disease, unspecified', 'ckd chronic kidney disease'],
  // Women's health and maternity
  ['Z34.9', 'Supervision of normal pregnancy, unspecified', 'antenatal anc pregnancy'],
  ['O13', 'Gestational hypertension', 'pregnancy induced hypertension pih'],
  ['O14.9', 'Pre-eclampsia, unspecified', 'pre-eclampsia preeclampsia'],
  ['O14.1', 'Severe pre-eclampsia', 'severe pre-eclampsia'],
  ['O15.9', 'Eclampsia, time period unspecified', 'eclampsia'],
  ['O20.0', 'Threatened abortion', 'threatened miscarriage bleeding in pregnancy'],
  ['O03.9', 'Spontaneous abortion, complete or unspecified, without complication', 'miscarriage abortion'],
  ['O00.9', 'Ectopic pregnancy, unspecified', 'ectopic pregnancy'],
  ['O21.0', 'Mild hyperemesis gravidarum', 'hyperemesis vomiting in pregnancy'],
  ['O24.4', 'Diabetes mellitus arising in pregnancy', 'gestational diabetes gdm'],
  ['O42.9', 'Premature rupture of membranes, unspecified', 'prom ruptured membranes'],
  ['O80.9', 'Single spontaneous delivery, unspecified', 'svd vaginal delivery'],
  ['O82.9', 'Delivery by caesarean section, unspecified', 'caesarean section cs'],
  ['O72.1', 'Other immediate postpartum haemorrhage', 'pph postpartum haemorrhage'],
  ['O98.6', 'Protozoal diseases complicating pregnancy', 'malaria in pregnancy'],
  ['O99.0', 'Anaemia complicating pregnancy', 'anaemia in pregnancy'],
  ['D25.9', 'Leiomyoma of uterus, unspecified', 'fibroid uterine fibroids myoma'],
  ['N92.0', 'Excessive and frequent menstruation with regular cycle', 'menorrhagia heavy periods'],
  ['N73.9', 'Female pelvic inflammatory disease, unspecified', 'pid pelvic inflammatory disease'],
  ['N76.0', 'Acute vaginitis', 'vaginitis vaginal discharge'],
  ['B37.3', 'Candidiasis of vulva and vagina', 'candidiasis thrush'],
  ['N97.9', 'Female infertility, unspecified', 'infertility'],
  // Newborn and children
  ['P59.9', 'Neonatal jaundice, unspecified', 'neonatal jaundice'],
  ['P36.9', 'Bacterial sepsis of newborn, unspecified', 'neonatal sepsis'],
  ['R56.0', 'Febrile convulsions', 'febrile convulsion seizure'],
  // Nervous system, mind, eyes, ears, joints
  ['G40.9', 'Epilepsy, unspecified', 'epilepsy seizure'],
  ['G43.9', 'Migraine, unspecified', 'migraine'],
  ['F32.9', 'Depressive episode, unspecified', 'depression'],
  ['F41.1', 'Generalized anxiety disorder', 'anxiety'],
  ['F20.9', 'Schizophrenia, unspecified', 'schizophrenia psychosis'],
  ['F10.2', 'Mental and behavioural disorders due to alcohol: dependence syndrome', 'alcohol dependence'],
  ['H10.9', 'Conjunctivitis, unspecified', 'conjunctivitis apollo red eye'],
  ['H66.9', 'Otitis media, unspecified', 'otitis media ear infection'],
  ['M54.5', 'Low back pain', 'low back pain lbp'],
  ['M17.9', 'Gonarthrosis, unspecified', 'knee osteoarthritis'],
  ['M10.9', 'Gout, unspecified', 'gout'],
  ['L30.9', 'Dermatitis, unspecified', 'dermatitis eczema rash'],
  // Symptoms, when no diagnosis is made yet
  ['R50.9', 'Fever, unspecified', 'fever pyrexia'],
  ['R51', 'Headache', 'headache'],
  ['R10.4', 'Other and unspecified abdominal pain', 'abdominal pain'],
  ['R05', 'Cough', 'cough'],
  ['R06.0', 'Dyspnoea', 'breathlessness difficulty breathing'],
  ['R07.4', 'Chest pain, unspecified', 'chest pain'],
  ['R11', 'Nausea and vomiting', 'vomiting nausea'],
  ['R42', 'Dizziness and giddiness', 'dizziness'],
  ['R55', 'Syncope and collapse', 'fainting collapse'],
  ['Z00.0', 'General medical examination', 'medical check up fitness'],
  ['Z30.9', 'Contraceptive management, unspecified', 'family planning contraception'],
].map(([code, name, words]) => ({ code, name, words }))

const BY_CODE = new Map(ICD10.map((d) => [d.code, d]))

// What a doctor would think of first for a presenting complaint (keyword in, codes out, most likely first).
const DIFFERENTIALS = [
  [/fever|pyrexia|hot body|febrile/, ['B54', 'A01.0', 'N39.0', 'J18.9', 'A41.9']],
  [/headache/, ['B54', 'I10', 'G43.9', 'G03.9', 'J01.9']],
  [/neck stiff|photophobia/, ['G03.9', 'B50.0']],
  [/cough|catarrh/, ['J06.9', 'J18.9', 'J20.9', 'J45.9', 'A16.2']],
  [/breath|dyspn|wheez/, ['J45.9', 'J18.9', 'I50.9', 'D64.9']],
  [/chest pain/, ['R07.4', 'I21.9', 'K21.9', 'J18.9']],
  [/abdominal pain|stomach pain|belly|epigastric/, ['K29.7', 'K35.8', 'A09', 'N39.0', 'K81.0']],
  [/right iliac|rif\b/, ['K35.8', 'O00.9', 'N73.9']],
  [/diarr|loose stool|watery stool/, ['A09', 'A00.9', 'A06.0', 'E86']],
  [/vomit|nausea/, ['A09', 'K29.7', 'B54', 'O21.0']],
  [/jaundice|yellow/, ['B16.9', 'B54', 'K80.2', 'P59.9']],
  [/convuls|seizure|fit\b|fitting/, ['R56.0', 'G40.9', 'B50.0', 'O15.9']],
  [/dysuria|painful micturition|burning urine|urine|frequency/, ['N39.0', 'N30.0', 'A54.9', 'E11.9']],
  [/difficulty passing urine|poor stream|nocturia/, ['N40', 'N39.0']],
  [/swelling of (the )?leg|leg swelling|pedal|oedema|edema/, ['I50.9', 'N18.9', 'O14.9']],
  [/bleeding per vagina|vaginal bleeding|pv bleeding/, ['O20.0', 'O03.9', 'O00.9', 'N92.0']],
  [/vaginal discharge|itching vagina/, ['N76.0', 'B37.3', 'N73.9', 'A54.9']],
  [/heavy (menses|period)|menorrhagia/, ['N92.0', 'D25.9']],
  [/pregnan|antenatal|anc\b|amenorrh/, ['Z34.9', 'O98.6', 'O99.0']],
  [/high blood pressure|hypertens/, ['I10', 'O13', 'O14.9']],
  [/dizz|giddi/, ['I10', 'D64.9', 'R42']],
  [/weak|tired|fatigue|malaise/, ['B54', 'D64.9', 'E11.9', 'B24']],
  [/weight loss/, ['B24', 'A16.2', 'E11.9', 'E05.9']],
  [/bone pain|joint pain|crisis/, ['D57.0', 'M10.9', 'M17.9']],
  [/back pain/, ['M54.5', 'N10']],
  [/rash|itch/, ['B86', 'L30.9', 'B35.9']],
  [/sore throat/, ['J02.9', 'J03.9']],
  [/\bear (pain|discharge)|earache/, ['H66.9']],
  [/red eye|eye discharge/, ['H10.9']],
  [/wound|injur|accident|rta|fall/, ['T14.1', 'T14.2', 'S06.0']],
  [/burn|scald/, ['T30.0']],
  [/snake/, ['T63.0']],
  [/swelling in the groin|groin swelling|hernia/, ['K40.9']],
]

export function icdByCode(code) {
  return BY_CODE.get(code) || null
}

// Search by name, code or everyday words. Best matches first.
export function searchIcd(query, limit = 6) {
  const q = String(query || '').trim().toLowerCase()
  if (q.length < 2) return []
  const scored = []
  for (const d of ICD10) {
    const name = d.name.toLowerCase()
    const code = d.code.toLowerCase()
    let score = 0
    if (code === q) score = 100
    else if (code.startsWith(q)) score = 80
    else if (name.startsWith(q)) score = 70
    else if (d.words.split(' ').some((w) => w.startsWith(q))) score = 60
    else if (name.includes(q)) score = 50
    else if (q.split(/\s+/).every((part) => name.includes(part) || d.words.includes(part))) score = 40
    if (score) scored.push([score, d])
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, limit).map(([, d]) => d)
}

// Likely diagnoses for the complaint text, most likely first, without repeats.
export function differentialsFor(complaint, limit = 6) {
  const text = String(complaint || '').toLowerCase()
  if (!text.trim()) return []
  const codes = []
  for (const [pattern, list] of DIFFERENTIALS) {
    if (pattern.test(text)) for (const code of list) if (!codes.includes(code)) codes.push(code)
  }
  return codes.slice(0, limit).map(icdByCode).filter(Boolean)
}

// How a chosen diagnosis reads in the note: plain name, code in brackets.
export function icdLabel(d) {
  return `${d.name} (ICD-10 ${d.code})`
}

// ICD-10 codes already written in a note, e.g. for an HMO claim.
export function codesInText(text) {
  return [...String(text || '').matchAll(/ICD-10 ([A-Z]\d{2}(?:\.\d{1,2})?)/g)].map((m) => m[1])
}
