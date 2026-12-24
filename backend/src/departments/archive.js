import { createHash } from 'node:crypto'
import { requireThat as check } from './core.js'
import { readExportFile } from '../supabase-storage.js'
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex')
const confidential =
  /password|passcode|passwd|pin_hash|^pin$|pinHash|auth_token|token|secret|passwordHash|credential|api_?key|private_?key|invite_?code|session_?key|signed_?url|^authorization$|signature_hash/i
export function redact(row) {
  if (Array.isArray(row)) return row.map(redact)
  if (!row || typeof row !== 'object')
    return typeof row === 'string' &&
      /([?&](token|signature|key)=|^Bearer )/i.test(row)
      ? '[protected]'
      : row
  return Object.fromEntries(
    Object.entries(row)
      .filter(([key]) => !confidential.test(key))
      .map(([key, v]) => [key, redact(v)]),
  )
}
// Explicit allowlist. Excludes auth, sync transport, AI subscriptions and unrelated platform records.
const tables =
  'branches profiles profile_roles staff staff_roles subscriptions module_entitlements tenant_modules patients visits appointments products batches customers suppliers sales sale_items purchase_orders purchase_order_items stock_movements transfers transfer_items stock_counts stock_count_items prescriptions prescription_items dispensings payments refunds expenses hmo_claims shift_reports complaints hr_actions staff_payments devices audit_logs support_tickets platform_messages hospital_settings feedback_reports ward_events ai_usage_events manager_briefings diagnostic_services diagnostic_orders surgeries'.split(
    ' ',
  )
export async function snapshot(db, h, download = readExportFile) {
  check(/^[a-zA-Z0-9_-]{1,100}$/.test(h), 'Invalid facility')
  const result = {
    facility: h,
    format: 1,
    created: new Date().toISOString(),
    tables: {},
    manifest: {},
    files: [],
  }
  let bytes = 0
  async function collect(name, sql) {
    const rows = (await db.query(sql, [h])).rows.map((row) => redact(row.entry))
    const encoded = JSON.stringify(rows)
    bytes += Buffer.byteLength(encoded)
    check(
      bytes <= 64000000,
      'Archive too large for interactive export. Use supervised offline export.',
    )
    result.tables[name] = rows
    result.manifest[name] = { count: rows.length, sha256: digest(encoded) }
  }
  await collect(
    'tenants',
    'select to_jsonb(t) as entry from public.tenants t where id=$1',
  )
  for (const name of tables) {
    await collect(
      name,
      'select to_jsonb(t) as entry from public.' +
        name +
        ' t where hospital_id=$1',
    )
  }
  await collect(
    'feedback_updates',
    'select to_jsonb(t) as entry from public.feedback_updates t join public.feedback_reports r on r.id=t.feedback_id where r.hospital_id=$1',
  )
  await collect(
    'feedback_messages',
    'select to_jsonb(t) as entry from public.feedback_messages t where sender_hospital_id=$1 or recipient_hospital_id=$1',
  )
  await collect(
    'departments',
    'select to_jsonb(t) as entry from private.department_work t where hospital_id=$1',
  )
  await collect(
    'department_audit',
    'select to_jsonb(t) as entry from private.department_audit t where hospital_id=$1',
  )
  // The sender owns the original document. Do not copy inbound clinical content or patient handoff codes.
  await collect('referral_events', 'select to_jsonb(t) as entry from private.referral_events t where hospital_id=$1')
  await collect('referrals_sent', "select to_jsonb(t) - 'handoff' as entry from private.referral_letters t where sender=$1")
  const files = await db.query(
    "select bucket_id,name from storage.objects where bucket_id in ('patient-files','product-images') and split_part(name,'/',1)=$1",
    [h],
  )
  for (const { bucket_id: bucket, name } of files.rows) {
    check(
      ['patient-files', 'product-images'].includes(bucket) &&
        name.startsWith(h + '/') &&
        name
          .split('/')
          .every((s) => /^[A-Za-z0-9_-]+(\.[a-zA-Z0-9]+)?$/.test(s)),
      'Review file location',
    )
    const buffer = await download(bucket, name)
    bytes += Math.ceil((buffer.length * 4) / 3)
    check(bytes <= 64000000, 'Archive exceeds interactive size limit')
    result.files.push({
      bucket,
      name,
      sha256: digest(buffer),
      base64: buffer.toString('base64'),
    })
  }
  return result
}
