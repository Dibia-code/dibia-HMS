// Medication safety checks shared by the doctor's prescription form and the pharmacy.
// Starter reference only: a pharmacist should review and extend these tables before go-live.
// Add a rule by adding a row; no code change is needed.

// Interaction rules: any drug matching `a` together with any drug matching `b`.
// Matching is by generic-name substring (lower case).
export const INTERACTION_RULES = [
  { id: 'warfarin-nsaid', a: ['warfarin'], b: ['diclofenac', 'ibuprofen', 'aspirin', 'naproxen', 'ketoprofen', 'piroxicam'], severity: 'major',
    message: 'Bleeding risk is raised when warfarin is taken with an NSAID or aspirin.' },
  { id: 'warfarin-tramadol', a: ['warfarin'], b: ['tramadol'], severity: 'major',
    message: 'Tramadol can raise the INR and the risk of bleeding in a patient on warfarin. Monitor INR closely.' },
  { id: 'tramadol-antidepressant', a: ['tramadol'], b: ['fluoxetine', 'sertraline', 'amitriptyline'], severity: 'major',
    message: 'Tramadol with an antidepressant can cause serotonin syndrome and seizures.' },
  { id: 'sildenafil-nitrate', a: ['sildenafil'], b: ['glyceryl trinitrate', 'isosorbide'], severity: 'major',
    message: 'Sildenafil with a nitrate can cause a severe drop in blood pressure.' },
  { id: 'ciprofloxacin-theophylline', a: ['ciprofloxacin'], b: ['theophylline'], severity: 'major',
    message: 'Ciprofloxacin can raise theophylline to toxic levels.' },
  { id: 'methotrexate-trimethoprim', a: ['methotrexate'], b: ['trimethoprim', 'cotrimoxazole'], severity: 'major',
    message: 'Methotrexate with trimethoprim raises the risk of serious blood toxicity.' },
  { id: 'clarithromycin-statin', a: ['clarithromycin'], b: ['simvastatin', 'atorvastatin'], severity: 'moderate',
    message: 'Clarithromycin raises statin levels and the risk of muscle damage.' },
  { id: 'acei-potassium', a: ['lisinopril', 'enalapril', 'captopril'], b: ['spironolactone', 'potassium'], severity: 'moderate',
    message: 'An ACE inhibitor with a potassium-raising drug can cause high potassium.' },
]

// Drug classes, used for allergy matching ("penicillin" allergy) and for duplicate therapy.
export const DRUG_CLASSES = {
  nsaid: { label: 'NSAIDs', members: ['diclofenac', 'ibuprofen', 'naproxen', 'aspirin', 'ketoprofen', 'piroxicam', 'meloxicam'],
    message: 'Two NSAIDs together raise the risk of stomach bleeding and kidney injury.' },
  penicillin: { label: 'penicillins', members: ['amoxicillin', 'ampicillin', 'cloxacillin', 'amoxycillin', 'amoxil', 'ampiclox', 'augmentin', 'co amoxiclav', 'coamoxiclav', 'flucloxacillin', 'penicillin', 'co-amoxiclav', 'piperacillin'],
    message: 'Two penicillins are rarely intended together.' },
  sulfa: { label: 'sulphonamides', members: ['cotrimoxazole', 'sulfamethoxazole', 'sulphadoxine'],
    message: 'Two sulphonamides are rarely intended together.' },
  opioid: { label: 'opioids', members: ['tramadol', 'codeine', 'morphine', 'pentazocine', 'pethidine'],
    message: 'Two opioids together raise the risk of sedation and breathing problems.' },
  artemisinin: { label: 'artemisinin-based antimalarials', members: ['artemether', 'artesunate', 'dihydroartemisinin', 'arteether'],
    message: 'Two artemisinin-based antimalarials duplicate the same treatment.' },
  ppi: { label: 'proton-pump inhibitors', members: ['omeprazole', 'esomeprazole', 'pantoprazole', 'lansoprazole'],
    message: 'Two proton-pump inhibitors duplicate the same treatment.' },
}

const norm = (s) => String(s || '').toLowerCase().trim()
const matches = (generic, terms) => terms.some((term) => generic.includes(term))
const base = (generic) => generic.split(/[\s\d(]/)[0]
export const classOf = (generic) => Object.entries(DRUG_CLASSES).find(([, cls]) => matches(generic, cls.members))?.[0] || null

export function allergyTokens(text) {
  const list = Array.isArray(text) ? text.join(',') : text
  return norm(list)
    .split(/[,;\n/]+|\band\b/)
    .map((t) => t.trim())
    .filter((t) => t && !/^(none|nil|nkda|no known( drug)? allergies?)$/.test(t))
}

/**
 * drugs:   the lines being prescribed or dispensed now: [{ name, generic }]
 * current: the patient's other active medicines: [{ name, generic, source }]
 *          (pending/active prescriptions, ward medication orders, recorded home medicines)
 * Returns each alert once: { id, kind: 'allergy'|'interaction'|'duplicate', severity, drugs, message }
 * where `drugs` lists the names of the new lines involved.
 */
export function medicationAlerts({ allergies, drugs, current = [] }) {
  const fresh = drugs.filter((d) => d?.name).map((d) => ({ name: d.name, generic: norm(d.generic || d.name), fresh: true }))
  const others = current.filter((d) => d?.name).map((d) => ({ name: d.name, generic: norm(d.generic || d.name), source: d.source }))
  const alerts = new Map()
  const add = (alert) => { if (!alerts.has(alert.id)) alerts.set(alert.id, alert) }
  const label = (d) => d.source ? `${d.name} (${d.source})` : d.name

  for (const d of fresh) {
    for (const entry of Array.isArray(allergies) ? allergies : [allergies]) {
      const drug = norm(d.name + ' ' + d.generic)
      for (const token of allergyTokens(entry?.substance || entry)) {
        const family = norm(entry?.drugClass) || classOf(token) || token.replace(/s$/, '')
        const cls = Object.hasOwn(DRUG_CLASSES, family) && DRUG_CLASSES[family]
        const related = family === 'penicillin' && /\b(cef|ceph|zinnat|rocephin)/.test(drug)
        const direct = drug.includes(token) || token.includes(d.generic) || (cls && matches(drug, cls.members))
        if (!direct && !related) continue
        const severity = direct && entry?.severity !== 'mild' ? 'major' : 'moderate'
        add({ id: `allergy|${token}|${d.name}|${severity}`, kind:'allergy', severity, drugs:[d.name],
          message: `Recorded allergy to ${token}. ${d.name} may be unsafe.` })
      }
    }
  }

  const pool = [...fresh, ...others]
  const pairs = []
  for (let i = 0; i < pool.length; i++) {
    for (let j = i + 1; j < pool.length; j++) {
      if (pool[i].fresh || pool[j].fresh) pairs.push([pool[i], pool[j]])
    }
  }
  for (const [x, y] of pairs) {
    const involved = [x, y].filter((d) => d.fresh).map((d) => d.name)
    const key = [x.name, y.name].sort().join('|')
    for (const rule of INTERACTION_RULES) {
      const hit = (matches(x.generic, rule.a) && matches(y.generic, rule.b)) || (matches(y.generic, rule.a) && matches(x.generic, rule.b))
      if (hit) add({ id: `interaction|${rule.id}|${key}`, kind: 'interaction', severity: rule.severity, drugs: involved,
        message: `${label(x)} with ${label(y)}: ${rule.message}` })
    }
    if (x.generic === y.generic || (base(x.generic).length > 3 && base(x.generic) === base(y.generic))) {
      add({ id: `duplicate|same|${key}`, kind: 'duplicate', severity: 'moderate', drugs: involved,
        message: `Duplicate medicine: ${label(x)} and ${label(y)} are the same drug.` })
    } else {
      const cls = classOf(x.generic)
      if (cls && cls === classOf(y.generic)) {
        add({ id: `duplicate|${cls}|${key}`, kind: 'duplicate', severity: 'moderate', drugs: involved,
          message: `Duplicate therapy (${DRUG_CLASSES[cls].label}): ${label(x)} and ${label(y)}. ${DRUG_CLASSES[cls].message}` })
      }
    }
  }
  return [...alerts.values()]
}

// Compatibility for older callers: one flag per affected drug, from the de-duplicated alerts.
export function checkFlags({ allergies, drugs, alsoTaking = [] }) {
  const current = alsoTaking.map((item) => typeof item === 'string' ? { name: item } : item)
  return medicationAlerts({ allergies, drugs, current })
    .flatMap((alert) => alert.drugs.map((drug) => ({ ...alert, drug })))
}

export function allergySource(patient) {
  return [...(patient?.allergyList || []), ...Array.from(new Set([...allergyTokens(patient?.legacyAllergies),...allergyTokens(patient?.allergies)])).filter(token =>
    !patient?.allergyList?.some(item => norm(item.substance) === token))]
}

export function enforceAllergies(patient, lines, override = {}) {
  const drugs = lines.map(l => ({name:l.name || l.drugName || l.medicine, generic:l.genericName || l.generic}))
  const flags = medicationAlerts({allergies:allergySource(patient), drugs}).filter(a => a.kind === 'allergy')
  if (flags.some(a => a.severity === 'major') &&
      !(override.roles?.includes('superintendent_pharmacist') && override.reason?.trim() && override.actorId)) {
    throw Object.assign(new Error('Blocked by recorded allergy. Request senior pharmacy review.'), {status:409})
  }
  return flags
}

export function checkRound(patient,event,events) {
  const medicine = event.kind === 'order' ? event.medicine :
    event.kind === 'administration' && event.outcome === 'given' ? events.find(e=>e.id===event.orderId)?.medicine : null
  if (medicine) enforceAllergies(patient,[{medicine}])
}
