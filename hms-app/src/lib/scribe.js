// Voice scribe: turns what a clinician says into note text and sends it to the right section.
// Rules only, on the device: section names said at the start of a phrase move the cursor,
// spoken units and frequencies become standard abbreviations, and a few spoken commands
// (scratch that, new line, stop dictation) control it. Plain JS so it can be tested.

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)
const NUMBER_WORDS = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const SUTURE = '(vicryl|prolene|nylon|monocryl|pds|silk|chromic catgut|chromic|catgut|ethilon)'

const RULES = [
  [/\bknife to skin\b/gi, 'skin incision'],
  [new RegExp(`\\b${SUTURE}\\s+(zero|oh|one|two|three|four|five|\\d)\\s*(?:oh|o|zero|naught|0)\\b`, 'gi'),
    (m, name, size) => `${cap(name.toLowerCase())} ${NUMBER_WORDS[size.toLowerCase()] ?? size}/0`],
  [new RegExp(`\\b${SUTURE}\\s+(\\d)0\\b`, 'gi'), (m, name, size) => `${cap(name.toLowerCase())} ${size}/0`],
  [/\b(\d+)\s*(?:millilit(?:re|er)s?|mls?|mils)\b/gi, '$1 ml'],
  [/\b(\d+(?:\.\d+)?)\s*milligrams?\b/gi, '$1 mg'],
  [/\b(\d+(?:\.\d+)?)\s*micrograms?\b/gi, '$1 mcg'],
  [/\b(\d+(?:\.\d+)?)\s*(?:grams?|gm)\b/gi, '$1 g'],
  [/\b(\d+(?:\.\d+)?)\s*(?:kilograms?|kilos?)\b/gi, '$1 kg'],
  [/\b(\d+(?:\.\d+)?)\s*(?:centimet(?:re|er)s?)\b/gi, '$1 cm'],
  [/\b(\d+(?:\.\d+)?)\s*(?:millimet(?:re|er)s? of mercury|mm of mercury)\b/gi, '$1 mmHg'],
  [/\b(\d+(?:\.\d+)?)\s*degrees?(?: celsius| centigrade)?\b/gi, '$1 °C'],
  [/\b(\d+(?:\.\d+)?)\s*(?:per ?cent)\b/gi, '$1%'],
  [/\b(\d{2,3}) over (\d{2,3})\b/gi, '$1/$2'],
  [/\b(\d+) beats per minute\b/gi, '$1 bpm'],
  [/\b(\d+) breaths per minute\b/gi, '$1/min'],
  [/\btwice (?:a day|daily)\b/gi, 'BD'],
  [/\bthree times (?:a day|daily)\b/gi, 'TDS'],
  [/\bfour times (?:a day|daily)\b/gi, 'QDS'],
  [/\bonce (?:a day|daily)\b/gi, 'daily'],
  [/\b(?:at night|at bedtime)\b/gi, 'nocte'],
  [/\bas (?:needed|required)\b/gi, 'PRN'],
  [/\b(?:immediately|right now) once\b/gi, 'STAT'],
  [/\bnil by mouth\b/gi, 'NBM'],
  [/\bintravenous(?:ly)?\b/gi, 'IV'],
  [/\bintramuscular(?:ly)?\b/gi, 'IM'],
  [/\bsubcutaneous(?:ly)?\b/gi, 'SC'],
  [/\b(?:by mouth|orally)\b/gi, 'PO'],
  [/\bblood pressure\b/gi, 'BP'],
  [/\bheart rate\b/gi, 'HR'],
  [/\boxygen saturation\b/gi, 'SpO₂'],
  [/\bestimated blood loss\b/gi, 'EBL'],
  [/\bright iliac fossa\b/gi, 'right iliac fossa'],
  [/\bfull blood count\b/gi, 'FBC'],
  [/\bmalaria parasites?\b/gi, 'MP'],
  [/\b(iv|im|sc|po|prn|bd|tds|qds|stat|bp|fbc|mp|ebl|nbm)\b/g, (m) => m.toUpperCase()],
  [/\bfull stop\b|\bperiod\b/gi, '.'],
  [/\bcomma\b/gi, ','],
  [/\bcolon\b/gi, ':'],
  [/\bquestion mark\b/gi, '?'],
  [/\bquery\b/gi, '?'],
  [/\b(?:new|next) line\b/gi, '\n'],
  [/\bnew paragraph\b/gi, '\n\n'],
]

// Clean up the spoken text: units, abbreviations, spoken punctuation, capitals.
export function normaliseSpeech(raw) {
  let text = ` ${String(raw || '').trim()} `
  for (const [pattern, to] of RULES) text = text.replace(pattern, to)
  text = text
    .replace(/[ \t]+([.,:;?%])/g, '$1')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
  // Capital letter at the start and after each full stop or new line.
  text = text.replace(/(^|[.?]\s+|\n)([a-z])/g, (m, lead, ch) => lead + ch.toUpperCase())
  return text
}

const COMMANDS = [
  ['undo', /^(?:scratch that|delete that|undo(?: that)?|remove that)$/i],
  ['stop', /^(?:stop (?:dictation|dictating|listening|scribe)|end dictation|finish dictation)$/i],
  ['pause', /^(?:pause (?:dictation|scribe|listening))$/i],
]

// Break one recognised phrase into actions: move to a section, write text, or run a command.
// fields: [{ key, label, aliases: ['findings', 'finding'] }]
export function parseUtterance(raw, fields, currentKey) {
  const said = String(raw || '').trim().replace(/[.!]+$/, '')
  if (!said) return []
  for (const [command, pattern] of COMMANDS) if (pattern.test(said)) return [{ type: 'command', command }]
  const names = fields.flatMap((f) => [f.label, ...(f.aliases || [])].map((alias) => ({ key: f.key, alias: alias.toLowerCase() })))
    .sort((a, b) => b.alias.length - a.alias.length)
  const actions = []
  let rest = said
  let key = currentKey
  // "next section findings ..." / "findings ..." / "findings: ..." at the start moves to that section.
  for (;;) {
    const lower = rest.toLowerCase().replace(/^(?:next section|go to|section|move to)\s+/, '')
    const offset = rest.length - lower.length
    const hit = names.find(({ alias }) => lower === alias || lower.startsWith(`${alias} `) || lower.startsWith(`${alias}:`) || lower.startsWith(`${alias},`))
    if (!hit) break
    key = hit.key
    actions.push({ type: 'section', key })
    rest = rest.slice(offset + hit.alias.length).replace(/^[\s:,]+/, '')
    if (!rest) break
  }
  const command = rest && COMMANDS.find(([, pattern]) => pattern.test(rest.trim()))
  if (command) actions.push({ type: 'command', command: command[0] })
  else if (rest) actions.push({ type: 'text', key, text: normaliseSpeech(rest) })
  return actions
}

// Add dictated text to what is already in the field, with sensible spacing and a full stop.
export function appendDictation(existing, text) {
  const current = String(existing || '')
  let piece = String(text || '').trim()
  if (!piece) return current
  if (!/[.?:!]$/.test(piece)) piece += '.'
  if (!current.trim()) return cap(piece)
  if (/\n\s*$/.test(current)) return current.replace(/[ \t]+$/, '') + cap(piece)
  const before = current.replace(/\s+$/, '')
  return `${before}${/[.?!:]$/.test(before) ? '' : '.'} ${cap(piece)}`
}

// Section names for the theatre operation note and ward rounds.
export const OP_NOTE_SCRIBE_FIELDS = [
  { key: 'procedure', label: 'Procedure', aliases: ['procedure performed', 'operation performed'] },
  { key: 'findings', label: 'Findings', aliases: ['finding', 'intraoperative findings'] },
  { key: 'complications', label: 'Complications', aliases: ['complication'] },
  { key: 'ebl', label: 'Blood loss', aliases: ['estimated blood loss', 'ebl'] },
  { key: 'drains', label: 'Drains', aliases: ['drain'] },
  { key: 'specimens', label: 'Specimens', aliases: ['specimen'] },
  { key: 'sutures', label: 'Sutures', aliases: ['suture', 'suture materials', 'closure'] },
  { key: 'histology', label: 'Histology', aliases: [] },
  { key: 'photography', label: 'Photography', aliases: ['photos', 'photographs'] },
  { key: 'postOp', label: 'Post-op orders', aliases: ['post op orders', 'post-op', 'post op', 'postoperative orders', 'orders'] },
]
export const ROUND_SCRIBE_FIELDS = [
  { key: 'reason', label: 'Reason', aliases: ['reason for review'] },
  { key: 'history', label: 'History', aliases: ['current medicines', 'medicines'] },
  { key: 'exam', label: 'Examination', aliases: ['exam', 'on examination'] },
  { key: 'observations', label: 'Observations', aliases: ['vitals', 'vital signs'] },
  { key: 'workingDiagnosis', label: 'Working diagnosis', aliases: ['diagnosis', 'impression'] },
  { key: 'finalDiagnosis', label: 'Final diagnosis', aliases: [] },
  { key: 'assessment', label: 'Assessment', aliases: [] },
  { key: 'plan', label: 'Plan', aliases: ['management plan', 'handover'] },
]
export const CLERKING_SCRIBE_FIELDS = [
  { key: 'presentingComplaint', label: 'Presenting complaint', aliases: ['complaint', 'complaining of', 'chief complaint'] },
  { key: 'historyOfPresentingComplaint', label: 'History of presenting complaint', aliases: ['history', 'hpc'] },
  { key: 'drugAllergyHistory', label: 'Drug history', aliases: ['allergies', 'drug and allergy history', 'medications'] },
  { key: 'pastMedicalSurgicalHistory', label: 'Past medical history', aliases: ['past history', 'past surgical history', 'medical history'] },
  { key: 'familySocialHistory', label: 'Family and social history', aliases: ['family history', 'social history'] },
  { key: 'examination', label: 'Examination', aliases: ['exam', 'on examination'] },
  { key: 'diagnosis', label: 'Diagnosis', aliases: ['impression', 'working diagnosis', 'differentials'] },
  { key: 'treatmentPlan', label: 'Plan', aliases: ['treatment plan', 'management plan'] },
]
