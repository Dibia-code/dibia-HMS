// Paid AI scribe: turns a doctor's dictated words into the note's sections with Claude.
//
// Who pays: the individual doctor (a personal plan in clinician_ai_subscriptions), not the facility.
// Who decides data may leave: the facility (hospital_settings.value.aiScribe === 'allowed'), because the
// facility is the data controller under the NDPA; and the doctor, who accepts the consent text each time.
//
// What is sent: only the transcript and the section names. No patient name, Dibia ID, visit number,
// date of birth or phone. Obvious identifiers in the transcript are masked before sending.
// What is stored: token counts per call for billing (ai_usage_events). Never the transcript or the output.
// The output is a suggestion; the app shows it for review and nothing is written until the doctor accepts.
import Anthropic from '@anthropic-ai/sdk'

export const AI_SCRIBE_CONSENT_VERSION = '2026-12-12'
export const AI_SCRIBE_MODEL = process.env.AI_SCRIBE_MODEL || 'claude-opus-5-5'
const MAX_TRANSCRIPT = 12000
const MAX_FIELDS = 20

const SYSTEM = `You are a clinical documentation assistant in a Nigerian hospital records system.
A doctor dictated hands-free (often gloved, during an operation or a ward round). Speech recognition produced the transcript below; it may contain recognition errors, filler words and self-corrections.

Your job: place what the doctor said into the note sections provided, written as a doctor would write it in the notes.
- Use only what was dictated. Never add findings, doses, results, diagnoses or plans that were not said. If something is missing, leave it out.
- Fix obvious speech-recognition errors in medical terms (e.g. "vicryl two oh" -> "Vicryl 2/0", "BD" for twice daily, "mmHg", "SpO2", drug names spelled correctly) only when the intended term is clear.
- When the doctor corrects themself ("no, sorry, 50 ml"), keep only the correction.
- Concise clinical style, standard abbreviations, full sentences where the doctor used them. British spelling.
- If the doctor names a section ("findings: ...", "post-op orders: ..."), put that content there. Otherwise choose the best section by meaning.
- Never include personal names, phone numbers or ID numbers; write "the patient" instead.
- Anything you could not hear clearly, could not place, or that looks clinically inconsistent (e.g. an implausible dose), list in "uncertain" as a short note for the doctor to check. Do not guess.
- A section with nothing dictated is an empty string.`

// Mask identifiers a doctor might say aloud. Names cannot be reliably detected, so the prompt also forbids them.
export function maskIdentifiers(text = '') {
  return String(text)
    .replace(/\bDBA-[A-Z0-9]{4}-[A-Z0-9]{4}\b/gi, '[ID]')
    .replace(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/g, '[email]')
    .replace(/(?:\+?234|\b0)[789][01]\d[\s-]?\d{3}[\s-]?\d{4}\b/g, '[phone]')
    .replace(/\b\d{9,}\b/g, '[number]')
}

export function validateScribeInput(body = {}) {
  const fields = Array.isArray(body.fields) ? body.fields : []
  const clean = fields.slice(0, MAX_FIELDS)
    .map((field) => ({ key: String(field?.key || '').trim(), label: String(field?.label || '').trim().slice(0, 80) }))
    .filter((field) => /^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(field.key) && field.label)
  const transcript = String(body.transcript || '').trim()
  if (!clean.length) return { error: 'Choose the note sections to fill.' }
  if (new Set(clean.map((field) => field.key)).size !== clean.length) return { error: 'Section names must be unique.' }
  if (!transcript) return { error: 'Nothing was dictated.' }
  if (transcript.length > MAX_TRANSCRIPT) return { error: `Dictation is too long for one tidy-up (${MAX_TRANSCRIPT} characters). Tidy it in parts.` }
  if (body.consent !== AI_SCRIBE_CONSENT_VERSION) return { error: 'Confirm the data notice before using the AI scribe.', code: 'CONSENT_REQUIRED' }
  return { fields: clean, transcript: maskIdentifiers(transcript) }
}

export function scribeSchema(fields) {
  return {
    type: 'object',
    properties: {
      sections: {
        type: 'object',
        properties: Object.fromEntries(fields.map((field) => [field.key, { type: 'string', description: field.label }])),
        required: fields.map((field) => field.key),
        additionalProperties: false,
      },
      uncertain: { type: 'array', items: { type: 'string' } },
    },
    required: ['sections', 'uncertain'],
    additionalProperties: false,
  }
}

export function buildScribeRequest({ fields, transcript }) {
  const sectionList = fields.map((field) => `- ${field.key}: ${field.label}`).join('\n')
  return {
    model: AI_SCRIBE_MODEL,
    max_tokens: 16000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    thinking: { type: 'adaptive' },
    output_config: { effort: 'medium', format: { type: 'json_schema', schema: scribeSchema(fields) } },
    // The system prompt never changes, so it is cached across every doctor's calls.
    system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
    messages: [{ role: 'user', content: `Note sections:\n${sectionList}\n\nTranscript:\n<transcript>\n${transcript}\n</transcript>` }],
  }
}

export function readScribeResponse(response, fields) {
  if (response.stop_reason === 'refusal') return { error: 'The AI scribe declined this dictation. Use the on-device scribe or type the note.', status: 422 }
  if (response.stop_reason === 'max_tokens') return { error: 'The dictation was too long to tidy in one go. Tidy it in parts.', status: 422 }
  const text = response.content.filter((block) => block.type === 'text').map((block) => block.text).join('')
  let parsed
  try { parsed = JSON.parse(text) } catch { return { error: 'The AI scribe returned an unreadable answer. Try again.', status: 502 } }
  const sections = {}
  for (const field of fields) {
    const value = parsed?.sections?.[field.key]
    if (typeof value === 'string' && value.trim()) sections[field.key] = value.trim()
  }
  const uncertain = Array.isArray(parsed?.uncertain) ? parsed.uncertain.filter((item) => typeof item === 'string' && item.trim()).slice(0, 10) : []
  return { sections, uncertain, model: response.model }
}

const isMissingTable = (error) => error?.code === '42P01'

// The doctor's own plan plus the facility's permission. Tables come from
// supabase/migrations/202612120001_clinician_ai_scribe.sql (not applied yet), so a missing table means "not set up".
export async function scribeAccess(query, auth) {
  const configured = Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) && process.env.AI_SCRIBE_ENABLED === 'true'
  const doctor = Boolean(auth.roles?.includes('doctor')) && !auth.permDenies?.includes('clinical.workspace')
  const settings = await query('select value from public.hospital_settings where hospital_id=$1', [auth.tenantId])
  const facilityAllows = settings.rows[0]?.value?.aiScribe === 'allowed'
  let plan = null
  try {
    const result = await query(`select plan, status, expires_at as "expiresAt" from public.clinician_ai_subscriptions
      where user_id=$1 and status='active' and (expires_at is null or expires_at > now())
      order by expires_at desc nulls first limit 1`, [auth.sub])
    plan = result.rows[0] || null
  } catch (error) { if (!isMissingTable(error)) throw error }
  const reason = !configured ? 'The AI scribe is not switched on for this server yet.'
    : !doctor ? 'The AI scribe is for doctors.'
      : !facilityAllows ? 'Your facility has not allowed dictation to be processed by the AI service. An admin can allow it in Settings.'
        : !plan ? 'The AI scribe is a personal subscription. Start your plan to use it.' : null
  return { allowed: !reason, reason, configured, doctor, facilityAllows, plan, consentVersion: AI_SCRIBE_CONSENT_VERSION, model: AI_SCRIBE_MODEL }
}

// Small in-memory limit per doctor: a slip of the pedal should not run up their bill.
const recent = new Map()
function overLimit(userId, now = Date.now(), perHour = Number(process.env.AI_SCRIBE_HOURLY_LIMIT || 40)) {
  const list = (recent.get(userId) || []).filter((t) => now - t < 3600000)
  if (list.length >= perHour) { recent.set(userId, list); return true }
  list.push(now)
  recent.set(userId, list)
  return false
}

export function registerAiScribeRoutes(app, auth, asyncRoute, { query, client } = {}) {
  let anthropic = client
  const claude = () => (anthropic ||= new Anthropic())

  app.get('/ai/scribe/status', auth, asyncRoute(async (req, res) => {
    res.json(await scribeAccess(query, req.auth))
  }))

  app.post('/ai/scribe', auth, asyncRoute(async (req, res) => {
    const access = await scribeAccess(query, req.auth)
    if (!access.allowed) return res.status(403).json({ message: access.reason, code: 'AI_SCRIBE_UNAVAILABLE' })
    const input = validateScribeInput(req.body)
    if (input.error) return res.status(400).json({ message: input.error, code: input.code })
    if (overLimit(req.auth.sub)) return res.status(429).json({ message: 'Hourly AI scribe limit reached. The on-device scribe still works.' })
    let response
    try {
      response = await claude().beta.messages.create(buildScribeRequest(input))
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError) return res.status(429).json({ message: 'The AI service is busy. Try again in a minute.' })
      if (error instanceof Anthropic.APIConnectionError) return res.status(503).json({ message: 'Could not reach the AI service. The on-device scribe still works.' })
      if (error instanceof Anthropic.APIError) return res.status(502).json({ message: 'The AI service could not tidy this dictation. Try again.' })
      throw error
    }
    const result = readScribeResponse(response, input.fields)
    // Billing record only: who, which model, how many tokens. No clinical text.
    try {
      await query(`insert into public.ai_usage_events (user_id, hospital_id, feature, model, input_tokens, output_tokens, cache_read_tokens)
        values ($1,$2,'scribe',$3,$4,$5,$6)`, [req.auth.sub, req.auth.tenantId, response.model,
        response.usage?.input_tokens || 0, response.usage?.output_tokens || 0, response.usage?.cache_read_input_tokens || 0])
    } catch (error) { if (!isMissingTable(error)) throw error }
    if (result.error) return res.status(result.status).json({ message: result.error })
    res.json(result)
  }))
}
