import { reportComplete } from './labForms.js'

const f = (name, unit, low, high, extra = {}) => ({ name, unit, low, high, ...extra })
// Widal titres; 1:80 and above is significant (Parklane microbiology form).
const WIDAL = ['Not significant (below 1:80)', '1:80', '1:160', '1:320', '1:640']
const withComponents = (service) => ({ ...service, components: service.fields ? service.fields.map((row) => row.name) : service.components })

// Prices are integer kobo. `form` picks the department request and result
// form in lib/labForms.js; `fields` are the tabulated result rows.
export const diagnosticServices = [
  { id: 'fbc', name: 'Full blood count', synonyms: 'FBC CBC complete blood count haemogram', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 500000, turnaroundMinutes: 120, fields: [
    f('Red blood cells', '×10¹²/L', 3.8, 5.5, { low_male: 4.5, high_male: 5.5, low_female: 3.8, high_female: 4.8 }),
    f('Haemoglobin', 'g/dL', 12, 17, { low_male: 13, high_male: 17, low_female: 12, high_female: 15.5 }),
    f('PCV', '%', 36, 50, { low_male: 40, high_male: 50, low_female: 36, high_female: 46 }),
    f('MCH', 'pg', null, null, { optional: true }),
    f('RDW-CV', '%', null, null, { optional: true }),
    f('RDW-SD', 'fL', null, null, { optional: true }),
    f('MCHC', 'g/dL', 32, 36),
    f('MCV', 'fL', 80, 100),
    f('White cell count', '×10⁹/L', 4, 11),
    f('Neutrophils', '%', 40, 75),
    f('Lymphocytes', '%', 20, 45),
    f('Monocytes', '%', 2, 10),
    f('Eosinophils', '%', 1, 6),
    f('Basophils', '%', 0, 1),
    f('Platelets', '×10⁹/L', 150, 400),
    f('MPV', 'fL', null, null, { optional: true }),
    f('PDW', 'fL', null, null, { optional: true }),
    f('Plateletcrit', '%', null, null, { optional: true }),
    f('Reticulocytes', '%', 0.5, 2.5, { optional: true }),
    f('Blasts', '%', null, 0, { optional: true }),
    f('Promyelocytes', '%', null, 0, { optional: true }),
    f('Myelocytes', '%', null, 0, { optional: true }),
    f('Metamyelocytes', '%', null, 0, { optional: true }),
    f('Bands', '%', null, 5, { optional: true }),
    f('Nucleated red cells', '/100 WBC', null, 0, { optional: true }),
    f('Prolymphocytes', '%', null, 0, { optional: true }),
    f('Promonocytes', '%', null, 0, { optional: true }),
  ] },
  { id: 'esr', name: 'Erythrocyte sedimentation rate', synonyms: 'ESR', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 100000, turnaroundMinutes: 90, fields: [
    f('ESR', 'mm/1st hr', 0, 20, { low_female: 0, high_female: 30 }),
  ] },
  { id: 'retics', name: 'Reticulocyte count', synonyms: 'retics', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 150000, turnaroundMinutes: 90, fields: [
    f('Reticulocytes', '%', 0.5, 2.5),
  ] },
  { id: 'sickling', name: 'Sickling test', synonyms: 'sickle cell screen', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 100000, turnaroundMinutes: 60, fields: [
    { name: 'Sickling', options: ['Negative', 'Positive'], normal: 'Negative' },
  ] },
  { id: 'film', name: 'Blood film for comment', synonyms: 'peripheral blood film report of film', area: 'Haematology', form: 'haematology', kind: 'specimen', priceKobo: 200000, turnaroundMinutes: 120, fields: [
    { name: 'Red cells', options: ['Normocytic normochromic', 'Microcytic hypochromic', 'Macrocytic', 'Dimorphic', 'Sickle cells seen', 'Other (see report)'], normal: 'Normocytic normochromic' },
    { name: 'White cells', options: ['Normal', 'Leucocytosis', 'Leucopenia', 'Abnormal cells (see report)'], normal: 'Normal' },
    { name: 'Platelets', options: ['Adequate', 'Reduced', 'Increased'], normal: 'Adequate' },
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
  { id: 'cp_glucose_fasting', name: 'Glucose (fasting)', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Glucose (fasting)', 'mmol/L', 3.6, 5.6)] },
  { id: 'cp_glucose_random', name: 'Glucose (random)', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Glucose (random)', 'mmol/L', 3.6, 6.7)] },
  { id: 'cp_glucose_2_hour_post_prandial', name: 'Glucose (2-hour post-prandial)', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Glucose (2-hour post-prandial)', 'mmol/L', null, 7.8)] },
  { id: 'cp_bilirubin_total', name: 'Bilirubin, total', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Bilirubin, total', 'µmol/L', 8.0, 17.0)] },
  { id: 'cp_bilirubin_direct', name: 'Bilirubin, direct', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Bilirubin, direct', 'µmol/L', null, 8)] },
  { id: 'cp_alkaline_phosphatase', name: 'Alkaline phosphatase', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Alkaline phosphatase', 'IU/L', 25, 92)] },
  { id: 'cp_alanine_transaminase_alt', name: 'Alanine transaminase (ALT)', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Alanine transaminase (ALT)', 'IU/L', 3, 40)] },
  { id: 'cp_aspartate_transaminase_ast', name: 'Aspartate transaminase (AST)', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Aspartate transaminase (AST)', 'IU/L', 5, 40)] },
  { id: 'cp_sodium', name: 'Sodium', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Sodium', 'mmol/L', 135, 145)] },
  { id: 'cp_potassium', name: 'Potassium', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Potassium', 'mmol/L', 3.5, 5.0)] },
  { id: 'cp_bicarbonate', name: 'Bicarbonate', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Bicarbonate', 'mmol/L', 21, 31)] },
  { id: 'cp_chloride', name: 'Chloride', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Chloride', 'mmol/L', 97, 108)] },
  { id: 'cp_urea', name: 'Urea', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Urea', 'mmol/L', 2.5, 8.5)] },
  { id: 'cp_creatinine', name: 'Creatinine', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Creatinine', 'µmol/L', 44.2, 194.5)] },
  { id: 'cp_cpk', name: 'CPK', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('CPK', 'IU/L', 5, 55, { low_female: 5, high_female: 35 })] },
  { id: 'cp_cpk_mb', name: 'CPK-MB', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('CPK-MB', 'IU/L', null, 8)] },
  { id: 'cp_total_cholesterol', name: 'Total cholesterol', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Total cholesterol', 'mmol/L', 3.6, 6.2)] },
  { id: 'cp_hdl_cholesterol', name: 'HDL cholesterol', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('HDL cholesterol', 'mmol/L', 0.8, 1.7)] },
  { id: 'cp_ldl_cholesterol', name: 'LDL cholesterol', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('LDL cholesterol', 'mmol/L', 1.9, 3.6)] },
  { id: 'cp_vldl_cholesterol', name: 'VLDL cholesterol', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('VLDL cholesterol', 'mmol/L', 0.4, 1.3)] },
  { id: 'cp_triglyceride', name: 'Triglyceride', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Triglyceride', 'mmol/L', 0.51, 2.2)] },
  { id: 'cp_acid_phosphatase_total', name: 'Acid phosphatase, total', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Acid phosphatase, total', 'IU/L', 0.9, 9.1)] },
  { id: 'cp_acid_phosphatase_prostatic', name: 'Acid phosphatase, prostatic', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Acid phosphatase, prostatic', 'IU/L', null, 10)] },
  { id: 'cp_amylase', name: 'Amylase', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Amylase', 'IU/L', 130, 320)] },
  { id: 'cp_calcium', name: 'Calcium', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Calcium', 'mmol/L', 2.2, 2.8)] },
  { id: 'cp_inorganic_phosphorus', name: 'Inorganic phosphorus', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Inorganic phosphorus', 'mmol/L', 1.1, 1.6)] },
  { id: 'cp_uric_acid', name: 'Uric acid', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Uric acid', 'mmol/L', 0.08, 0.4)] },
  { id: 'cp_total_protein', name: 'Total protein', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Total protein', 'g/L', 62, 80)] },
  { id: 'cp_albumin', name: 'Albumin', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Albumin', 'g/L', 30, 50)] },
  { id: 'cp_globulin', name: 'Globulin', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Globulin', 'g/L', 18, 30)] },
  { id: 'cp_csf_protein', name: 'CSF protein', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('CSF protein', 'g/L', 0.15, 0.4)] },
  { id: 'cp_csf_sugar', name: 'CSF sugar', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('CSF sugar', 'mmol/L', 2.5, 5.0)] },
  { id: 'cp_caeruloplasmin', name: 'Caeruloplasmin', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Caeruloplasmin', 'mg/L', 300, 600)] },
  { id: 'cp_iron', name: 'Iron', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Iron', 'µmol/L', 13, 32)] },
  { id: 'cp_tibc', name: 'TIBC', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('TIBC', 'µmol/L', 45, 70)] },
  { id: 'cp_magnesium', name: 'Magnesium', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Magnesium', 'mmol/L', 0.72, 1.0)] },
  { id: 'cp_lipase', name: 'Lipase', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Lipase', 'IU/L', null, null)] },
  { id: 'cp_aldolase', name: 'Aldolase', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Aldolase', 'IU/L', null, null)] },
  { id: 'cp_alpha_fetoprotein', name: 'Alpha-fetoprotein', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Alpha-fetoprotein', 'ng/mL', null, null)] },
  { id: 'cp_psa', name: 'PSA', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('PSA', 'ng/mL', null, 4.0)] },
  { id: 'cp_fsh', name: 'FSH', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('FSH', 'mIU/mL', null, null)] },
  { id: 'cp_lh', name: 'LH', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('LH', 'mIU/mL', null, null)] },
  { id: 'cp_progesterone', name: 'Progesterone', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Progesterone', 'ng/mL', null, null)] },
  { id: 'cp_prolactin', name: 'Prolactin', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('Prolactin', 'ng/mL', null, null)] },
  { id: 'cp_tsh', name: 'TSH', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('TSH', 'µIU/mL', 0.4, 4.2)] },
  { id: 'cp_t3', name: 'T3', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('T3', 'ng/mL', 0.8, 2.0)] },
  { id: 'cp_t4', name: 'T4', synonyms: 'Parklane chemical pathology form', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 250000, turnaroundMinutes: 180, fields: [f('T4', 'µg/dL', 4.5, 11.6)] },
  { id: 'hba1c', name: 'HbA1c', synonyms: 'glycated haemoglobin A1c diabetes', area: 'Chemical pathology', form: 'chemistry', kind: 'specimen', priceKobo: 900000, turnaroundMinutes: 240, fields: [
    f('HbA1c', '%', 4, 5.6),
  ] },
  { id: 'culture', name: 'Urine microscopy, culture and sensitivity', synonyms: 'MCS C&S urine culture', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 650000, turnaroundMinutes: 2880 },
  { id: 'hvs_wet', name: 'HVS wet prep, culture and sensitivity', synonyms: 'high vaginal swab HVS wet preparation trichomonas candida', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 600000, turnaroundMinutes: 2880 },
  { id: 'gram', name: 'Gram stain', synonyms: 'gram stain smear', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 200000, turnaroundMinutes: 60 },
  { id: 'occult', name: 'Stool occult blood', synonyms: 'FOBT faecal occult blood stool analysis', area: 'Microbiology', form: 'serology', kind: 'specimen', priceKobo: 200000, turnaroundMinutes: 60, fields: [
    { name: 'Occult blood', options: ['Negative', 'Positive'], normal: 'Negative' },
  ] },
  { id: 'swab_mcs', name: 'Swab microscopy, culture and sensitivity', synonyms: 'HVS wound swab ear swab MCS', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 700000, turnaroundMinutes: 2880 },
  { id: 'stool_mcs', name: 'Stool microscopy and culture', synonyms: 'stool MCS ova cysts', area: 'Microbiology', form: 'microbiology', kind: 'specimen', components: ['Culture'], priceKobo: 600000, turnaroundMinutes: 2880 },
  { id: 'mp', name: 'Malaria parasite (blood film)', synonyms: 'MP malaria smear thick film', area: 'Parasitology', form: 'parasitology', kind: 'specimen', priceKobo: 150000, turnaroundMinutes: 45, fields: [
    { name: 'Malaria parasite', options: ['Not seen', 'Seen'], normal: 'Not seen' },
    { name: 'Species', options: ['Not applicable', 'P. falciparum', 'P. malariae', 'P. ovale', 'P. vivax', 'Mixed'], normal: 'Not applicable' },
    { name: 'Density', options: ['Not applicable', '+ (1–10 per 100 fields)', '++ (11–100 per 100 fields)', '+++ (1–10 per field)', '++++ (>10 per field)'], normal: 'Not applicable' },
  ] },
  { id: 'widal', name: 'Widal test', synonyms: 'typhoid salmonella', area: 'Serology and immunology', form: 'serology', kind: 'specimen', priceKobo: 200000, turnaroundMinutes: 60, fields: [
    { name: 'S. typhi O', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. typhi H', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. paratyphi A O', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. paratyphi A H', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. paratyphi B O', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. paratyphi B H', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. paratyphi C O', options: WIDAL, normal: WIDAL[0] },
    { name: 'S. paratyphi C H', options: WIDAL, normal: WIDAL[0] },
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
  { id: 'echo', name: '2D echocardiography', synonyms: '2D echo cardiac ultrasound ECG room', area: 'Cardiology', form: 'cardiology', narrative: 'echo', kind: 'study', priceKobo: 2500000, turnaroundMinutes: 1440 },
  { id: 'physio', name: 'Physiotherapy assessment and treatment', synonyms: 'physio rehabilitation', area: 'Physiotherapy', form: 'physiotherapy', kind: 'study', priceKobo: 500000, turnaroundMinutes: 1440 },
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
  if (['ordered','rejected'].includes(order.status) && !order.creditApproval) actions.approveCredit='Approve credit'
  if (order.releases.length) actions.notify = 'Record critical notification'
  return actions
}

export function advanceDiagnostic(order, action, input, actor, at, sampleId) {
  if (!diagnosticActions(order)[action]) throw new Error('This action is unavailable for the current order.')
  if (['collect','arrive','refer'].includes(action) && order.paymentRequired && !order.paid && !order.emergency &&
      !(order.creditApproval?.by && order.creditApproval?.reason && order.creditApproval?.at)) throw Error('Awaiting payment. Emergency care and approved credit may proceed.')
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
  if(action==='approveCredit'){
    if(!actor.roles?.includes('facility_admin') || !detail) throw Error('Hospital administrator and credit reason required.')
    next.creditApproval={by:actor.userId,reason:detail,at}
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
