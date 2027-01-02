import {destination,respond} from '@/features/doctor/teamRequests'
import {hmsDemoModeEnabled,withDemoDoctor} from '@/lib/runtimeMode'
import {permits} from '../../../backend/src/shared/doctor-level.js'
import {registrationContact} from '@/lib/contact'
import { patientNames } from '@/lib/intake'
import { enforceAllergies } from '@/lib/interactions'
import { canReadRecord } from '../../../backend/src/policy.js'
import { advanceDiagnostic, diagnosticServices } from '@/lib/diagnostics'
import { missingRequestDetails, studyNumber } from '@/lib/labForms'
import { getDB } from './db'
import { STORES } from './schema'
import { uuid } from '@/lib/id'
import { newDibiaId, newVisitNo, newReceiptNo, newClaimNo } from '@/lib/ids'
import { fefoOrder, expiredWithStock, isExpired } from '@/lib/stock'
import { permissionsFor, can as hasPerm, PERM } from '@/auth/permissions'
import { hospitalConfig, routingDepartments } from '@/lib/hospital'
import { canReviewVisit, consultationCharges } from '@/lib/consultation'
import { unsignedNoteBlocksClose } from '@/lib/consultationRecord'
import { cashReceipt, settlement } from '@/lib/billing'
import { hashPin } from '@/lib/pin'
import { resultMediaProblem, RESULT_MEDIA_MAX_FILES } from '@/lib/resultMedia'
import { chargeTaxClass, productTaxClass } from '@/lib/tax'
import { bookingCharges, nextStage, stageBlockers } from '@/lib/surgery'

// Change bus — mutations dispatch a 'change' event so live queries (useLiveQuery)
// can refresh without a manual reload. detail.entities lists what changed.
export const dataBus = new EventTarget()
// Share only an invalidation signal. Each tab re-reads with its own scoped reader.
const requestsChannel=hmsDemoModeEnabled()&&typeof BroadcastChannel!=='undefined'
  ? new BroadcastChannel('dibia.demo.requests') : null
if(requestsChannel)requestsChannel.onmessage=()=>emitChange(['visits'])
function emitChange(entities) {
  dataBus.dispatchEvent(new CustomEvent('change', { detail: { entities: [...new Set(entities)] } }))
}

// ---------------------------------------------------------------------------
// Repository — the app's ONLY data entry point (the adapter seam). Backed by
// IndexedDB today; the same methods can front a REST/GraphQL client later
// (see remoteClient.js). Every mutation applies its change AND appends an outbox
// op with a fresh opId in one transaction, so a change is never persisted
// without its sync being queued (idempotency, §6).
// ---------------------------------------------------------------------------

function hasHospitalIndex(entity) {
  return STORES[entity]?.indexes?.some((i) => i.name === 'by_hospital')
}
function hasBranchIndex(entity) {
  return STORES[entity]?.indexes?.some((i) => i.name === 'by_branch')
}

// Staff + record pairs viewed recently, so re-renders do not flood the audit trail.


// Outpatient visits whose work is done once the bill is paid: the doctor signed with a
// leaving next step (or pharmacy is finished), or it was a pharmacy-only walk-in.
const LEAVING_STEPS = ['complete', 'followup', 'referral', 'pharmacy', 'cashier']
export function readyToLeaveAfterPayment(visit) {
  if (!visit || visit.type === 'inpatient' || visit.status !== 'at_cashier') return false
  if (visit.pharmacyOnly) return true
  return LEAVING_STEPS.includes(visit.clinical?.consultation?.fields?.destination)
}

export class LocalRepository {
  constructor({ reader = null, hospitalId = null, branchId = null } = {}) {
    this.reader = reader
    this.hospitalId = hospitalId
    this.branchId = branchId
  }

  // Lab scientist attaches a photo or video to a result. Demo Hospital only:
  // the Blob stays in this browser's IndexedDB and is never synced.
  async addDemoResultMedia({ visitId, orderId, actorId, file }) {
    if (this.hospitalId !== 'hosp_demo') throw new Error('Result attachments are available in Demo Hospital.')
    const check = resultMediaProblem(file)
    if (check) throw new Error(check)
    const db = await getDB()
    const tx = db.transaction(['visits', 'staff', 'staff_roles', 'result_media', 'audit_log'], 'readwrite')
    const visit = await tx.objectStore('visits').get(visitId)
    const actor = await tx.objectStore('staff').get(actorId)
    const links = await tx.objectStore('staff_roles').index('by_staff').getAll(actorId)
    const branchId = this.branchId || actor?.branchId
    if (!visit || visit.hospitalId !== this.hospitalId || actor?.hospitalId !== this.hospitalId || actor.active === false ||
        (branchId && visit.branchId !== branchId) || !links.some((link) => link.role === 'laboratory_technician')) {
      throw new Error('Only the laboratory can attach result media to this visit.')
    }
    const existing = await tx.objectStore('result_media').index('by_order').getAll(orderId)
    if (existing.length >= RESULT_MEDIA_MAX_FILES) throw new Error(`Up to ${RESULT_MEDIA_MAX_FILES} files per investigation.`)
    const at = new Date().toISOString()
    const row = {
      id: uuid(), hospitalId: this.hospitalId, branchId: visit.branchId, visitId, orderId,
      name: file.name || 'attachment', type: file.type, size: file.size, blob: file,
      at, authorId: actorId, author: actor.name,
    }
    await tx.objectStore('result_media').put(row)
    await tx.objectStore('audit_log').put({
      ...this._audit('clinical.result_media_added', visit.visitNo, { actorId, file: row.name }), branchId: visit.branchId, at,
    })
    await tx.done
    emitChange(['result_media', 'audit_log'])
    return row
  }

  async removeDemoResultMedia({ id, actorId }) {
    const db = await getDB()
    const tx = db.transaction(['result_media', 'audit_log'], 'readwrite')
    const row = await tx.objectStore('result_media').get(id)
    if (!row || row.hospitalId !== this.hospitalId || row.authorId !== actorId) throw new Error('You can only remove files you attached.')
    await tx.objectStore('result_media').delete(id)
    await tx.objectStore('audit_log').put({
      ...this._audit('clinical.result_media_removed', row.visitId, { actorId, file: row.name }), branchId: row.branchId, at: new Date().toISOString(),
    })
    await tx.done
    emitChange(['result_media', 'audit_log'])
  }

  // Return a copy scoped to a tenant/branch without mutating this instance.
  withScope({ reader = this.reader, hospitalId = this.hospitalId, branchId = this.branchId }) {
    return new LocalRepository({ hospitalId, branchId, reader })
  }

  // ------------------------------------------------------------------ reads
  async get(entity, id) {
    const db = await getDB()
    const row = await db.get(entity, id)
    if (this.reader && !canReadRecord(entity, this.reader, row)) return undefined
    if (row && hasHospitalIndex(entity) && this.hospitalId != null && row.hospitalId !== this.hospitalId) return undefined
    return row
  }

  // list(entity, { branchId, filter, sort, limit }). When the store is tenant
  // scoped, results are always constrained to this.hospitalId (§3 — enforced
  // here at the query layer, never left to the router).
  async list(entity, opts = {}) {
    const db = await getDB()
    let rows

    if (hasHospitalIndex(entity) && this.hospitalId != null) {
      rows = await db.getAllFromIndex(entity, 'by_hospital', this.hospitalId)
    } else {
      rows = await db.getAll(entity)
    }

    if (this.reader) rows = rows.filter(row => canReadRecord(entity, this.reader, row))
    const branchId = opts.branchId ?? this.branchId
    if (branchId != null && hasBranchIndex(entity)) {
      rows = rows.filter((r) => r.branchId == null || r.branchId === branchId)
    }
    if (typeof opts.filter === 'function') rows = rows.filter(opts.filter)
    if (typeof opts.sort === 'function') rows = rows.sort(opts.sort)
    if (opts.limit != null) rows = rows.slice(0, opts.limit)
    return rows
  }

  async listByIndex(entity, index, key) {
    const db = await getDB()
    let rows = await db.getAllFromIndex(entity, index, key)
    if (this.reader) rows = rows.filter(row => canReadRecord(entity, this.reader, row))
    return hasHospitalIndex(entity) && this.hospitalId != null ? rows.filter((row) => row.hospitalId === this.hospitalId) : rows
  }

  async findByIndex(entity, index, key) {
    const db = await getDB()
    const row = await db.getFromIndex(entity, index, key)
    if (this.reader && !canReadRecord(entity, this.reader, row)) return undefined
    if (row && hasHospitalIndex(entity) && this.hospitalId != null && row.hospitalId !== this.hospitalId) return undefined
    return row
  }

  // ----------------------------------------------------------------- writes
  async create(entity, data) {
    const now = new Date().toISOString()
    const record = {
      id: data.id || uuid(),
      ...data,
      createdAt: data.createdAt || now,
      updatedAt: now,
    }
    if (hasHospitalIndex(entity) && record.hospitalId == null) {
      record.hospitalId = this.hospitalId
    }
    await this._commit([{ entity, op: 'create', record }])
    return record
  }

  async update(entity, id, patch) {
    const db = await getDB()
    const existing = await db.get(entity, id)
    if (!existing) throw new Error(`${entity} ${id} not found`)
    const record = { ...existing, ...patch, id, updatedAt: new Date().toISOString() }
    if (entity === 'patients') {
      if (existing.hospitalId !== this.hospitalId || record.hospitalId !== this.hospitalId) throw Error('Patient unavailable')
      record.revision = (existing.revision || 0) + 1
    }
    await this._commit([{ entity, op: 'update', record }])
    return record
  }

  async patientConflict(id) {
    const db = await getDB()
    const rows = (await db.getAll('outbox')).filter(e => e.entity==='patients' && e.recordId===id && e.tenantId===this.hospitalId)
    if (rows[0]?.status==='conflict') return {...rows[0],draft:rows.at(-1).payload,latestRevision:rows.at(-1).payload.revision}
  }

  async resolveConflict(entry, local, reason, actorId) {
    const db = await getDB()
    const tx = db.transaction(['outbox','meta','patients'],'readwrite')
    const queue = tx.objectStore('outbox')
    const rows = (await queue.getAll()).filter(e=>e.entity==='patients' && e.recordId===entry.recordId && e.tenantId===this.hospitalId)
    const first = rows[0]
    const server = first?.server
    if (!reason.trim() || !server || server.hospitalId!==this.hospitalId || first.opId!==entry.opId ||
        rows.at(-1).payload.revision!==entry.latestRevision || rows.some(e=>e.op!=='update')) throw Error('Refresh and review the latest edits.')
    const updatedAt = new Date().toISOString()
    const draft = rows.at(-1).payload
    const record = {...server,...(local ? draft : {}),revision:(server.revision||0)+1,updatedAt}
    const allergies = [server,draft].flatMap(p=>[p.allergies || []].flat())
    record.allergies = [...new Map(allergies.map(a=>[JSON.stringify(a),a])).values()]
    await tx.objectStore('meta').put({key:'review.'+first.opId,value:{rows,local,reason,actorId,updatedAt}})
    for (const row of rows) await queue.delete(row.seq)
    await queue.add({...first,opId:uuid(),server:undefined,status:'pending',payload:record})
    await tx.objectStore('patients').put(record)
    await tx.done
    emitChange(['patients'])
  }

  async remove(entity, id) {
    const db = await getDB()
    const existing = await db.get(entity, id)
    const record = { ...(existing || {}), id, ...(existing?.hospitalId || !this.hospitalId ? {} : { hospitalId: this.hospitalId }) }
    await this._commit([{ entity, op: 'delete', record }])
    return { id }
  }

  // ------------------------------------------------------------ domain ops
  // A sale touches several stores and must be atomic + idempotent (§6). The
  // whole thing is one transaction: write the sale, decrement stock for each
  // line, append an audit entry, and queue one sync op per affected record.
  async recordSale(sale) {
    const now = new Date().toISOString()
    const record = {
      id: sale.id || uuid(),
      ...sale,
      hospitalId: sale.hospitalId ?? this.hospitalId,
      branchId: sale.branchId ?? this.branchId,
      status: 'completed',
      createdAt: now,
      updatedAt: now,
    }

    const db = await getDB()
    const tx = db.transaction(['patients', 'sales', 'products', 'batches', 'stock_movements', 'audit_log', 'outbox'], 'readwrite')

    const products = tx.objectStore('products')
    const saleLines = await Promise.all((record.items || []).map(async (line) => ({
      line, product: await products.get(line.productId),
    })))
    if (record.patientId) {
      const patient = await tx.objectStore('patients').get(record.patientId)
      if (!patient || patient.hospitalId !== this.hospitalId) throw Error('Linked patient unavailable.')
      enforceAllergies(patient,saleLines.map(({product,line})=>product || line))
    }
    for (const { product } of saleLines) {
      if (!product || product.hospitalId !== record.hospitalId) throw new Error('A sale item is no longer available.')
      if (product.rx || product.controlled) throw new Error(`${product.name} must be handled through Dispensing.`)
    }

    await tx.objectStore('sales').put(record)
    await this._enqueue(tx, { entity: 'sales', op: 'create', recordId: record.id, payload: record })

    // Take stock first-expiry-first-out from batches, in the same transaction.
    for (const { line, product } of saleLines) {
      const { draws, shortfall, all } = await this._drawFefo(tx, product, line.qty)
      await this._commitDraws(tx, product, all, draws, shortfall, {
        type: 'sale', staffId: record.cashierId, staffName: record.cashierName, ref: record.reference,
      })
    }

    const audit = {
      id: uuid(), hospitalId: record.hospitalId, branchId: record.branchId,
      action: 'sale.recorded', ref: record.reference, actorId: record.cashierId,
      amount: record.total, at: now,
    }
    await tx.objectStore('audit_log').put(audit)
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: audit.id, payload: audit })

    await tx.done
    emitChange(['sales', 'products', 'audit_log'])
    return record
  }

  // Staff end-of-shift report → management Reports → closing sessions (§5).
  async submitShiftReport(report) {
    const now = new Date().toISOString()
    const record = {
      id: report.id || uuid(),
      ...report,
      hospitalId: report.hospitalId ?? this.hospitalId,
      branchId: report.branchId ?? this.branchId,
      status: 'submitted',
      createdAt: now,
      updatedAt: now,
    }
    await this._commit([{ entity: 'shift_reports', op: 'create', record }])
    return record
  }

  async listPaymentSyncIssues() {
    const db = await getDB()
    const queue = await db.getAll('outbox')
    return queue.filter((entry) => entry.entity === 'payments' && entry.tenantId === this.hospitalId &&
      (!this.branchId || !entry.payload?.branchId || entry.payload.branchId === this.branchId))
  }

  async hasPendingShiftReport(id) {
    const db = await getDB()
    const queue = await db.getAll('outbox')
    return queue.some((entry) =>
      entry.entity === 'shift_reports' && entry.recordId === id && entry.tenantId === this.hospitalId
    )
  }

  // Create or update a staff member together with their role assignments.
  // Roles are many-to-many via the staff_roles join table (§4): a person's
  // access is the UNION of permissions across every role they hold. This
  // reconciles the join rows against the picked slugs — adding newly-selected
  // roles, deleting unpicked ones — in ONE transaction with the staff record,
  // and queues a sync op for every affected row.
  async saveStaff({ id, roleSlugs = [], actorId, statusChange, ...fields }) {
    const now = new Date().toISOString()
    const db = await getDB()
    const tx = db.transaction(['staff', 'staff_roles', 'audit_log', 'outbox'], 'readwrite')
    const staffStore = tx.objectStore('staff')
    const rolesStore = tx.objectStore('staff_roles')

    // 1. Upsert the staff record.
    const existing = id ? await staffStore.get(id) : null
    const staff = {
      id: id || uuid(),
      ...existing,
      ...fields,
      hospitalId: fields.hospitalId ?? existing?.hospitalId ?? this.hospitalId,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    }
    await staffStore.put(staff)
    await this._enqueue(tx, {
      entity: 'staff', op: existing ? 'update' : 'create', recordId: staff.id, payload: staff,
    })

    // 2. Reconcile the join rows: remove unpicked, add newly picked.
    const current = await rolesStore.index('by_staff').getAll(staff.id)
    const currentSlugs = new Set(current.map((r) => r.role))
    const wanted = new Set(roleSlugs)
    for (const row of current) {
      if (!wanted.has(row.role)) {
        await rolesStore.delete(row.id)
        await this._enqueue(tx, { entity: 'staff_roles', op: 'delete', recordId: row.id, payload: { ...row, hospitalId: staff.hospitalId } })
      }
    }
    for (const slug of wanted) {
      if (!currentSlugs.has(slug)) {
        const link = { id: uuid(), staffId: staff.id, role: slug, hospitalId: staff.hospitalId, createdAt: now, updatedAt: now }
        await rolesStore.put(link)
        await this._enqueue(tx, { entity: 'staff_roles', op: 'create', recordId: link.id, payload: link })
      }
    }

    // 3. Audit trail.
    const audit = {
      id: uuid(), hospitalId: staff.hospitalId, branchId: staff.branchId ?? null,
      action: statusChange ? `staff.${statusChange.replace(' ', '_')}` : existing ? 'staff.updated' : 'staff.created',
      ref: staff.name, at: now, actorId: actorId ?? null,
      before: existing ? { active: existing.active !== false, roles: current.map((r) => r.role), grants: existing.permGrants || [], denies: existing.permDenies || [] } : undefined,
      after: { active: staff.active !== false, roles: [...wanted], grants: staff.permGrants || [], denies: staff.permDenies || [] },
    }
    await tx.objectStore('audit_log').put(audit)
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: audit.id, payload: audit })

    await tx.done
    emitChange(['staff', 'staff_roles', 'audit_log'])
    return staff
  }

  // Remove a staff member and all of their join rows together (§4) so no
  // orphaned staff_roles survive; each deletion is queued for sync.
  async removeStaff(id, actorId = null) {
    const db = await getDB()
    const tx = db.transaction(['staff', 'staff_roles', 'audit_log', 'outbox'], 'readwrite')
    const staff = await tx.objectStore('staff').get(id)
    const rows = await tx.objectStore('staff_roles').index('by_staff').getAll(id)
    for (const row of rows) {
      await tx.objectStore('staff_roles').delete(row.id)
      await this._enqueue(tx, { entity: 'staff_roles', op: 'delete', recordId: row.id, payload: { ...row, hospitalId: staff?.hospitalId || this.hospitalId } })
    }
    await tx.objectStore('staff').delete(id)
    await this._enqueue(tx, { entity: 'staff', op: 'delete', recordId: id, payload: { ...(staff || {}), id, hospitalId: staff?.hospitalId || this.hospitalId } })
    const audit = {
      id: uuid(), hospitalId: staff?.hospitalId || this.hospitalId, branchId: staff?.branchId ?? null,
      action: 'staff.deleted', ref: staff?.name || id, at: new Date().toISOString(), actorId,
      before: { active: staff?.active !== false, roles: rows.map((row) => row.role) },
    }
    await tx.objectStore('audit_log').put(audit)
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: audit.id, payload: audit })
    await tx.done
    emitChange(['staff', 'staff_roles', 'audit_log'])
    return { id }
  }

  async createClaim({ scheme, items, actor }) {
    const now = new Date().toISOString()
    const record = {
      id: uuid(), claimNo: newClaimNo(), scheme, items,
      amount: items.reduce((sum, i) => sum + i.amount, 0),
      status: 'draft', hospitalId: this.hospitalId, createdBy: actor?.id ?? null, createdAt: now, updatedAt: now,
    }
    await this._commit([
      { entity: 'hmo_claims', op: 'create', record },
      { entity: 'audit_log', op: 'create', record: this._audit('hmo.claim_created', `${scheme} · ${record.claimNo}`, { actorId: actor?.id, after: { amount: record.amount } }) },
    ])
    return record
  }

  async updateClaim(id, patch, { actor, action }) {
    const db = await getDB()
    const claim = await db.get('hmo_claims', id)
    const before = {}
    for (const k of Object.keys(patch)) before[k] = claim[k]
    await this._commit([
      { entity: 'hmo_claims', op: 'update', record: { ...claim, ...patch, updatedAt: new Date().toISOString() } },
      { entity: 'audit_log', op: 'create', record: this._audit(action, `${claim.scheme} · ${claim.claimNo}`, { actorId: actor?.id, before, after: patch }) },
    ])
  }

  // ------------------------------------------------------------ stock ops
  async _drawFefo(tx, product, qty, { forceBatchId } = {}) {
    const all = await tx.objectStore('batches').index('by_product').getAll(product.id)
    // Expired stock is a hard stop: it is never drawn, by any route (review P0 #4).
    const pool = forceBatchId ? all.filter((b) => b.id === forceBatchId && !isExpired(b)) : fefoOrder(all)
    let remaining = qty
    const draws = []
    for (const batch of pool) {
      if (remaining <= 0) break
      const take = Math.min(batch.balance || 0, remaining)
      if (take > 0) {
        draws.push({ batch, qty: take })
        remaining -= take
      }
    }
    return { draws, shortfall: remaining, all }
  }

  async _commitDraws(tx, product, all, draws, shortfall, ctx) {
    const now = new Date().toISOString()
    let running = all.reduce((sum, b) => sum + (b.balance || 0), 0)
    for (const { batch, qty } of draws) {
      const after = { ...batch, balance: batch.balance - qty, updatedAt: now }
      await tx.objectStore('batches').put(after)
      await this._enqueue(tx, { entity: 'batches', op: 'update', recordId: after.id, payload: after })
      const stockBefore = running
      running -= qty
      await this._putMovement(tx, product, {
        batchId: batch.id, batchNo: batch.batchNo, type: ctx.type, qty: -qty,
        batchBefore: batch.balance, batchAfter: after.balance, stockBefore, stockAfter: running,
      }, ctx)
    }
    if (shortfall > 0 && ctx.type === 'sale') {
      await this._putMovement(tx, product, {
        batchId: null, batchNo: null, type: 'sale', qty: -shortfall,
        batchBefore: null, batchAfter: null, stockBefore: running, stockAfter: running,
        note: `${shortfall} unit(s) sold with no batch stock recorded`,
      }, ctx)
    }
    await this._setProductTotal(tx, product, running)
    return draws.map(({ batch, qty }) => ({ batch, qty }))
  }

  async _setProductTotal(tx, product, total) {
    const updated = { ...product, quantity: total, updatedAt: new Date().toISOString() }
    await tx.objectStore('products').put(updated)
    // Sync the FULL record: the sync-change payload is broadcast to other
    // devices (and re-pulled by this one) via a whole-record `put`, so a partial
    // {id, quantity} payload would overwrite name/price/category with a stub.
    await this._enqueue(tx, { entity: 'products', op: 'update', recordId: updated.id, payload: updated })
    return updated
  }

  async _putMovement(tx, product, fields, ctx) {
    const row = {
      id: uuid(),
      hospitalId: product.hospitalId,
      branchId: product.branchId ?? this.branchId,
      productId: product.id,
      productName: product.name,
      staffId: ctx.staffId ?? null,
      staffName: ctx.staffName ?? '',
      ref: ctx.ref ?? '',
      reason: ctx.reason ?? '',
      at: new Date().toISOString(),
      ...fields,
    }
    await tx.objectStore('stock_movements').put(row)
    await this._enqueue(tx, { entity: 'stock_movements', op: 'create', recordId: row.id, payload: row })
    return row
  }

  async _auditIn(tx, action, ref, extra = {}) {
    const row = this._audit(action, ref, extra)
    await tx.objectStore('audit_log').put(row)
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: row.id, payload: row })
  }

  async createProduct({ product, batch, actor }) {
    const now = new Date().toISOString()
    const units = Number(batch.received) || 0
    const record = {
      id: uuid(),
      ...product,
      quantity: units,
      initialStock: units,
      thresholdOverride: product.thresholdOverride ?? null,
      hospitalId: this.hospitalId,
      branchId: this.branchId,
      createdAt: now,
      updatedAt: now,
    }
    record.reorderLevel = Math.ceil(units * 0.25)
    const db = await getDB()
    const tx = db.transaction(['products', 'batches', 'stock_movements', 'audit_log', 'outbox'], 'readwrite')
    await tx.objectStore('products').put(record)
    await this._enqueue(tx, { entity: 'products', op: 'create', recordId: record.id, payload: record })
    if (units > 0) await this._putBatch(tx, record, batch, actor, 0)
    await this._auditIn(tx, 'product.created', record.name, { actorId: actor?.id })
    await tx.done
    emitChange(['products', 'batches', 'stock_movements', 'audit_log'])
    return record
  }

  async _putBatch(tx, product, batch, actor, stockBefore) {
    const now = new Date().toISOString()
    const units = Number(batch.received) || 0
    const row = {
      id: uuid(),
      hospitalId: product.hospitalId,
      branchId: product.branchId ?? this.branchId,
      productId: product.id,
      batchNo: batch.batchNo || 'UNNUMBERED',
      mfgDate: batch.mfgDate || null,
      expiry: batch.expiry || null,
      received: units,
      balance: units,
      cost: Number(batch.cost) || 0,
      price: Number(batch.price) || product.price || 0,
      supplier: batch.supplier || '',
      receivedBy: actor?.id ?? null,
      receivedByName: actor?.name ?? '',
      receivedAt: now,
      createdAt: now,
      updatedAt: now,
    }
    await tx.objectStore('batches').put(row)
    await this._enqueue(tx, { entity: 'batches', op: 'create', recordId: row.id, payload: row })
    await this._putMovement(tx, product, {
      batchId: row.id, batchNo: row.batchNo, type: 'receipt', qty: units,
      batchBefore: 0, batchAfter: units, stockBefore, stockAfter: stockBefore + units,
    }, { staffId: actor?.id, staffName: actor?.name, ref: row.supplier ? `From ${row.supplier}` : '' })
    return row
  }

  async receiveStock({ productId, batch, actor }) {
    const db = await getDB()
    const tx = db.transaction(['products', 'batches', 'stock_movements', 'audit_log', 'outbox'], 'readwrite')
    const product = await tx.objectStore('products').get(productId)
    if (!product) throw new Error('Product not found')
    const before = await tx.objectStore('batches').index('by_product').getAll(productId)
    const stockBefore = before.reduce((sum, b) => sum + (b.balance || 0), 0)
    const row = await this._putBatch(tx, product, batch, actor, stockBefore)
    await this._setProductTotal(tx, product, stockBefore + row.received)
    await this._auditIn(tx, 'stock.received', `${product.name} · ${row.batchNo}`, {
      actorId: actor?.id, after: { quantity: row.received, batchNo: row.batchNo },
    })
    await tx.done
    emitChange(['products', 'batches', 'stock_movements', 'audit_log'])
    return row
  }

  async setThreshold(productId, value, actor) {
    const db = await getDB()
    const product = await db.get('products', productId)
    const base = product.initialStock ?? product.quantity ?? 0
    const override = value === null || value === '' ? null : Math.max(0, Number(value))
    const effective = override ?? Math.ceil(base * 0.25)
    await this._commit([
      { entity: 'products', op: 'update', record: { ...product, thresholdOverride: override, reorderLevel: effective, updatedAt: new Date().toISOString() } },
      {
        entity: 'audit_log', op: 'create',
        record: this._audit('product.threshold', product.name, {
          actorId: actor?.id, before: { threshold: product.reorderLevel }, after: { threshold: effective },
        }),
      },
    ])
  }

  async adjustBatch({ batchId, newBalance, kind = 'adjustment', reason, actor }) {
    const db = await getDB()
    const tx = db.transaction(['products', 'batches', 'stock_movements', 'audit_log', 'outbox'], 'readwrite')
    const batch = await tx.objectStore('batches').get(batchId)
    const product = await tx.objectStore('products').get(batch.productId)
    const all = await tx.objectStore('batches').index('by_product').getAll(product.id)
    const stockBefore = all.reduce((sum, b) => sum + (b.balance || 0), 0)
    const balance = Math.max(0, Number(newBalance))
    const diff = balance - batch.balance
    const after = { ...batch, balance, updatedAt: new Date().toISOString() }
    await tx.objectStore('batches').put(after)
    await this._enqueue(tx, { entity: 'batches', op: 'update', recordId: after.id, payload: after })
    await this._putMovement(tx, product, {
      batchId, batchNo: batch.batchNo, type: kind, qty: diff,
      batchBefore: batch.balance, batchAfter: balance, stockBefore, stockAfter: stockBefore + diff,
    }, { staffId: actor?.id, staffName: actor?.name, reason })
    await this._setProductTotal(tx, product, stockBefore + diff)
    await this._auditIn(tx, `stock.${kind}`, `${product.name} · ${batch.batchNo}`, {
      actorId: actor?.id, reason, before: { balance: batch.balance }, after: { balance },
    })
    await tx.done
    emitChange(['products', 'batches', 'stock_movements', 'audit_log'])
  }

  async archiveProduct(id, actor) {
    const db = await getDB()
    const product = await db.get('products', id)
    await this._commit([
      { entity: 'products', op: 'update', record: { ...product, archived: true, archivedAt: new Date().toISOString(), updatedAt: new Date().toISOString() } },
      { entity: 'audit_log', op: 'create', record: this._audit('product.archived', product.name, { actorId: actor?.id }) },
    ])
  }

  // Finds the pharmacist (or other approver) whose PIN was entered.
  async verifyApprover(pin) {
    const db = await getDB()
    const staff = (await db.getAllFromIndex('staff', 'by_hospital', this.hospitalId)).filter((s) => s.active !== false && s.pinHash)
    for (const member of staff) {
      if ((await hashPin(pin, member.id)) !== member.pinHash) continue
      const roles = (await db.getAllFromIndex('staff_roles', 'by_staff', member.id)).map((r) => r.role)
      if (hasPerm(permissionsFor(roles), PERM.PHARMACY_APPROVE)) return { id: member.id, name: member.name }
    }
    return null
  }

  async setStaffPin(staffId, pin) {
    const db = await getDB()
    const member = await db.get('staff', staffId)
    const pinHash = await hashPin(pin, staffId)
    await this._commit([
      { entity: 'staff', op: 'update', record: { ...member, pinHash, updatedAt: new Date().toISOString() } },
      { entity: 'audit_log', op: 'create', record: this._audit('staff.pin_set', member.name) },
    ])
  }

  // ---------------------------------------------------------- prescriptions
  async createPrescription({ visit, patient, encounterId, source, prescriber, lines, actor, acknowledgedAlerts = [] }) {
    const now = new Date().toISOString()
    const record = {
      id: uuid(),
      hospitalId: this.hospitalId,
      branchId: visit.branchId ?? this.branchId,
      visitId: visit.id,
      visitNo: visit.visitNo,
      ...(encounterId ? { encounterId } : {}),
      patientId: patient.id,
      patientName: patient.fullName,
      dibiaId: patient.dibiaId,
      source,
      prescriber: prescriber || '',
      status: 'pending',
      lines: lines.map((l) => ({ id: uuid(), status: 'pending', dispensedQty: 0, ...l })),
      // Safety alerts the prescriber saw and acknowledged before sending (the pharmacist still checks them).
      ...(acknowledgedAlerts.length ? { acknowledgedAlerts: acknowledgedAlerts.map(({ id, kind, severity, message }) => ({ id, kind, severity, message, by: actor?.name || prescriber || '', at: now })) } : {}),
      createdBy: actor?.id ?? null,
      createdAt: now,
      updatedAt: now,
    }
    const changes = [{ entity: 'prescriptions', op: 'create', record }]
    if (!encounterId && !visit.clinical && ['waiting', 'with_doctor'].includes(visit.status)) {
      changes.push({ entity: 'visits', op: 'update', record: { ...visit, status: 'at_pharmacy', updatedAt: now } })
    }
    changes.push({
      entity: 'audit_log', op: 'create',
      record: this._audit(source === 'external' ? 'prescription.logged_external' : 'prescription.received',
        `${patient.fullName} · ${lines.length} line(s)${acknowledgedAlerts.length ? ` · ${acknowledgedAlerts.length} safety alert(s) acknowledged by prescriber` : ''}`, { actorId: actor?.id }),
    })
    if (!encounterId) {
      await this._commit(changes)
      return record
    }

    const db = await getDB()
    const tx = db.transaction(['visits','staff','patients','prescriptions','audit_log','outbox'], 'readwrite')
    const current = await tx.objectStore('visits').get(visit.id)
    const clinical = current?.clinical
    const encounter = [clinical?.draft, clinical?.consultation, clinical?.roundDraft, ...(clinical?.rounds || [])]
      .find((item) => item?.id === encounterId)
    const clinician=current?.route?.doctorId && await tx.objectStore('staff').get(current.route.doctorId)
    const currentPatient=await tx.objectStore('patients').get(patient.id)
    if (!currentPatient || currentPatient.hospitalId!==this.hospitalId || current?.hospitalId !== this.hospitalId || current?.status === 'closed' ||
        (this.branchId && current.branchId !== this.branchId) || current.patientId !== patient.id ||
        !encounter || encounter.authorId !== actor?.id ||
        (current.route?.doctorId && current.route.doctorId !== actor.id && clinician?.authUserId!==actor.id) ||
        (!current.route?.doctorId && current.route?.doctor && current.route.doctor !== actor.name)) {
      throw new Error('This encounter is no longer available for prescribing.')
    }
    const prescriptions = tx.objectStore('prescriptions')
    const previous = await prescriptions.index('by_visit').getAll(current.id)
    const lineDetails = (items) => items.map(({ drugName, dose, frequency, duration, qty }) =>
      [drugName.toLowerCase(), dose, frequency, duration, qty].join('|')).sort().join('\n')
    if (previous.some((rx) => rx.encounterId === encounterId && rx.status === 'pending' &&
        lineDetails(rx.lines || []) === lineDetails(record.lines))) {
      throw new Error('An identical prescription is already pending for this encounter.')
    }
    enforceAllergies(currentPatient,record.lines)
    await prescriptions.add(record)
    if(this.hospitalId!=='hosp_demo')await this._enqueue(tx,{entity:'prescriptions',op:'create',recordId:record.id,payload:record})
    await tx.objectStore('audit_log').add(changes.at(-1).record)
    await tx.done
    emitChange(['prescriptions', 'audit_log'])
    return record
  }

  async preparePharmacyCharge({ prescriptionId, lineId, qty, productId, forceBatchId, actor }) {
    const db = await getDB()
    const tx = db.transaction(['prescriptions', 'visits', 'products', 'batches', 'audit_log', 'outbox'], 'readwrite')
    const rx = await tx.objectStore('prescriptions').get(prescriptionId)
    const line = rx?.lines.find((item) => item.id === lineId)
    const product = await tx.objectStore('products').get(productId)
    const visit = rx && await tx.objectStore('visits').get(rx.visitId)
    if (!visit || !line || !product || product.archived || line.status === 'cancelled' ||
        !Number.isInteger(qty) || qty < 1 || qty > line.qty - (line.dispensedQty || 0)) {
      tx.abort()
      throw new Error('Check the prescription and quantity before billing')
    }
    const charges = visit.charges || []
    if (charges.some((charge) => charge.prescriptionId === rx.id && charge.lineId === lineId && !charge.dispensingId)) {
      tx.abort()
      throw new Error('This medicine is already on the cashier bill')
    }
    const { draws, shortfall } = await this._drawFefo(tx, product, qty, { forceBatchId })
    if (shortfall || draws.some(({ batch }) => isExpired(batch))) {
      tx.abort()
      throw new Error('Insufficient unexpired stock for this quantity')
    }
    const now = new Date().toISOString()
    const billed = draws.map(({ batch, qty: count }) => ({
      id: uuid(), type: 'pharmacy', label: product.name, qty: count,
      unitPrice: batch.price || product.price || 0, taxClass: productTaxClass(product), at: now,
      prescriptionId: rx.id, lineId, productId, batchId: batch.id,
    }))
    const record = { ...visit, charges: [...charges, ...billed], updatedAt: now }
    await tx.objectStore('visits').put(record)
    await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: visit.id, payload: record })
    await this._auditIn(tx, 'pharmacy.billed', `${product.name} x${qty} · ${rx.patientName}`, { actorId: actor.id })
    await tx.done
    emitChange(['visits', 'audit_log'])
  }

  async cancelPharmacyCharge({ prescriptionId, lineId, actor }) {
    const db = await getDB()
    const tx = db.transaction(['prescriptions', 'visits', 'audit_log', 'outbox'], 'readwrite')
    const rx = await tx.objectStore('prescriptions').get(prescriptionId)
    const visit = rx && await tx.objectStore('visits').get(rx.visitId)
    const pending = (visit?.charges || []).filter((c) => c.prescriptionId === prescriptionId && c.lineId === lineId && !c.dispensingId)
    if (!pending.length) { tx.abort(); throw new Error('No outstanding pharmacy charge') }
    const record = { ...visit, charges: visit.charges.filter((c) => !pending.includes(c)), updatedAt: new Date().toISOString() }
    await tx.objectStore('visits').put(record)
    await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: visit.id, payload: record })
    await this._auditIn(tx, 'pharmacy.bill_cancelled', rx.patientName, { actorId: actor.id, before: { charges: pending } })
    await tx.done
    emitChange(['visits', 'audit_log'])
  }

  async dispenseLine({ prescriptionId, lineId, qty, productId, forceBatchId, approvals = {}, flags = [], substituted, config, actor }) {
    const db = await getDB()
    const tx = db.transaction(
      ['patients', 'prescriptions', 'visits', 'products', 'batches', 'stock_movements', 'dispensings', 'payments', 'audit_log', 'outbox'],
      'readwrite',
    )
    const rx = await tx.objectStore('prescriptions').get(prescriptionId)
    if (!rx) { tx.abort(); throw new Error('Prescription not found') }
    const line = rx.lines.find((l) => l.id === lineId)
    if (!line) { tx.abort(); throw new Error('Prescription line not found') }
    const product = await tx.objectStore('products').get(productId)
    if (!product) { tx.abort(); throw new Error('Product not found') }
    const patient = await tx.objectStore('patients').get(rx.patientId)
    if (!patient || patient.hospitalId !== this.hospitalId) throw Error('Patient unavailable.')
    enforceAllergies(patient,[product],{roles:actor.roles,actorId:actor.id,reason:approvals.flagOverride?.reason})
    const visit = await tx.objectStore('visits').get(rx.visitId)
    const charges = [...(visit.charges || [])]
    const billed = charges.filter((c) => c.prescriptionId === prescriptionId && c.lineId === lineId && !c.dispensingId)
    if (!Number.isInteger(qty) || qty < 1 || qty > line.qty - (line.dispensedQty || 0) || line.status === 'cancelled') {
      tx.abort()
      throw new Error('Quantity exceeds the remaining prescription')
    }
    let stock
    if (billed.length || (config?.pharmacyCollectPayments === false)) {
      const payments = await tx.objectStore('payments').index('by_visit').getAll(visit.id)
      if (!billed.length || settlement(visit, payments, config).balance > 0) {
        tx.abort()
        throw new Error('The cashier must settle the bill before dispensing')
      }
      const all = await tx.objectStore('batches').index('by_product').getAll(product.id)
      const draws = billed.map((charge) => ({ batch: all.find((b) => b.id === charge.batchId), qty: charge.qty }))
      if (product.archived || billed.reduce((total, c) => total + c.qty, 0) !== qty ||
          draws.some(({ batch, qty: count }) => !batch || isExpired(batch) || batch.balance < count)) {
        tx.abort()
        throw new Error('Billed stock is no longer available. Cancel the charge and refer any credit to the cashier.')
      }
      stock = { draws, shortfall: 0, all }
    } else {
      stock = await this._drawFefo(tx, product, qty, { forceBatchId })
    }
    const { draws, shortfall, all } = stock
    const given = qty - shortfall
    if (given <= 0) {
      tx.abort()
      throw new Error('No stock available to dispense')
    }
    const now = new Date().toISOString()
    const records = []
    for (const { batch, qty: take } of draws) {
      const d = {
        id: uuid(),
        hospitalId: rx.hospitalId,
        branchId: rx.branchId,
        prescriptionId: rx.id,
        lineId,
        visitId: rx.visitId,
        visitNo: rx.visitNo,
        patientId: rx.patientId,
        patientName: rx.patientName,
        productId: product.id,
        drugName: product.name,
        prescribedName: line.drugName,
        substituted: !!substituted,
        qty: take,
        returnedQty: 0,
        batchId: batch.id,
        batchNo: batch.batchNo,
        expiry: batch.expiry,
        unitPrice: billed.find((c) => c.batchId === batch.id)?.unitPrice ?? (batch.price || product.price || 0),
        dose: line.dose,
        frequency: line.frequency,
        duration: line.duration,
        flags: flags.map((f) => ({ kind: f.kind, message: f.message })),
        approvals,
        staffId: actor.id,
        staffName: actor.name,
        at: now,
        createdAt: now,
        updatedAt: now,
      }
      await tx.objectStore('dispensings').put(d)
      await this._enqueue(tx, { entity: 'dispensings', op: 'create', recordId: d.id, payload: d })
      const charge = billed.find((c) => c.batchId === batch.id)
      if (charge) charges[charges.indexOf(charge)] = { ...charge, dispensingId: d.id }
      else charges.push({ id: uuid(), type: 'pharmacy', label: product.name, qty: take, unitPrice: d.unitPrice, taxClass: productTaxClass(product), at: now, dispensingId: d.id })
      records.push(d)
    }

    await this._commitDraws(tx, product, all, draws, 0, {
      type: 'dispense', staffId: actor.id, staffName: actor.name, ref: `${rx.patientName} · ${rx.visitNo}`,
    })

    const dispensed = (line.dispensedQty || 0) + given
    const lineStatus = dispensed >= line.qty ? 'done' : 'partial'
    const lines = rx.lines.map((l) =>
      l.id === lineId
        ? {
            ...l,
            dispensedQty: dispensed,
            status: lineStatus,
            outstandingNote: lineStatus === 'partial' ? `${line.qty - dispensed} outstanding` : '',
          }
        : l,
    )
    const complete = lines.every((l) => ['done', 'cancelled', 'out_of_stock'].includes(l.status))
    const anyProgress = lines.some((l) => l.status === 'done' || l.status === 'partial')
    const rxAfter = { ...rx, lines, status: complete ? 'complete' : anyProgress ? 'partial' : 'pending', updatedAt: now }
    await tx.objectStore('prescriptions').put(rxAfter)
    await this._enqueue(tx, { entity: 'prescriptions', op: 'update', recordId: rx.id, payload: rxAfter })

    const nextVisit = { ...visit, charges, updatedAt: now }
    if (complete && !billed.length && visit.status === 'at_pharmacy') nextVisit.status = 'at_cashier'
    await tx.objectStore('visits').put(nextVisit)
    await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: visit.id, payload: nextVisit })

    await this._auditIn(tx, 'drug.dispensed', `${product.name} x${given} · ${rx.patientName}`, {
      actorId: actor.id,
      after: { batches: records.map((r) => `${r.batchNo} x${r.qty}`), substituted: !!substituted, flags: flags.length, approvals },
    })
    if (forceBatchId) await this._auditIn(tx, 'fefo.override', `${product.name} · ${records[0]?.batchNo}`, { actorId: approvals.fefoBy || actor.id })
    // One audit entry per approved alert: the alert, the reason, the approving pharmacist and the time.
    for (const override of approvals.overrides || []) {
      await this._auditIn(tx, `override.${override.kind}`, `${product.name} · ${rx.patientName} · ${override.message}`, {
        actorId: override.approverId || actor.id,
        after: { alert: override.message, kind: override.kind, reason: override.reason || '', approvedBy: override.by, dispensedBy: actor.name },
      })
    }
    await tx.done
    emitChange(['prescriptions', 'visits', 'products', 'batches', 'stock_movements', 'dispensings', 'audit_log'])
    return { records, given, short: qty - given }
  }

  // The pharmacy must work even when stock was never counted in (PRD 7.3):
  // the drug is handed over, logged as "stock not recorded", and billed.
  async dispenseUntracked({ prescriptionId, lineId, qty, productId, drugName, unitPrice, approvals = {}, flags = [], config, actor }) {
    const db = await getDB()
    const tx = db.transaction(['patients', 'prescriptions', 'visits', 'products', 'batches', 'stock_movements', 'dispensings', 'audit_log', 'outbox'], 'readwrite')
    const rx = await tx.objectStore('prescriptions').get(prescriptionId)
    if (!rx) { tx.abort(); throw new Error('Prescription not found') }
    const line = rx.lines.find((l) => l.id === lineId)
    if (!line) { tx.abort(); throw new Error('Prescription line not found') }
    const visit = await tx.objectStore('visits').get(rx.visitId)
    if ((config?.pharmacyCollectPayments === false) || line.status === 'cancelled' || !Number.isInteger(qty) || qty < 1 || qty > line.qty - (line.dispensedQty || 0) ||
        (visit.charges || []).some((c) => c.prescriptionId === prescriptionId && c.lineId === lineId && !c.dispensingId)) {
      tx.abort()
      throw new Error('Check the outstanding quantity and cashier bill first')
    }
    const product = productId ? await tx.objectStore('products').get(productId) : null
    const patient = await tx.objectStore('patients').get(rx.patientId)
    if (!patient || patient.hospitalId !== this.hospitalId) throw Error('Patient unavailable.')
    enforceAllergies(patient,[product || {drugName}],{roles:actor.roles,actorId:actor.id,reason:approvals.flagOverride?.reason})
    if (product) {
      const batches = await tx.objectStore('batches').index('by_product').getAll(product.id)
      if (!fefoOrder(batches).length && expiredWithStock(batches).length) {
        tx.abort()
        throw new Error(`${product.name}: only expired stock is recorded. Expired stock cannot be dispensed. Suggest an alternative or mark it out of stock.`)
      }
    }
    const now = new Date().toISOString()
    const name = product?.name || drugName
    const d = {
      id: uuid(), hospitalId: rx.hospitalId, branchId: rx.branchId, prescriptionId: rx.id, lineId,
      visitId: rx.visitId, visitNo: rx.visitNo, patientId: rx.patientId, patientName: rx.patientName,
      productId: product?.id ?? null, drugName: name, prescribedName: line.drugName, substituted: false,
      qty, returnedQty: 0, batchId: null, batchNo: 'Not recorded', expiry: null, untracked: true,
      unitPrice: Number(unitPrice) || 0, dose: line.dose, frequency: line.frequency, duration: line.duration,
      flags: flags.map((f) => ({ kind: f.kind, message: f.message })), approvals,
      staffId: actor.id, staffName: actor.name, at: now, createdAt: now, updatedAt: now,
    }
    await tx.objectStore('dispensings').put(d)
    await this._enqueue(tx, { entity: 'dispensings', op: 'create', recordId: d.id, payload: d })
    if (product) {
      await this._putMovement(tx, product, {
        batchId: null, batchNo: null, type: 'dispense', qty: 0, batchBefore: null, batchAfter: null,
        stockBefore: product.quantity || 0, stockAfter: product.quantity || 0,
        note: `${qty} dispensed with no batch stock recorded`,
      }, { staffId: actor.id, staffName: actor.name, ref: `${rx.patientName} · ${rx.visitNo}` })
    }

    const charges = [...(visit.charges || []), { id: uuid(), type: 'pharmacy', label: name, qty, unitPrice: d.unitPrice, taxClass: product ? productTaxClass(product) : 'zero_rated', at: now, dispensingId: d.id }]
    const dispensed = (line.dispensedQty || 0) + qty
    const status = dispensed >= line.qty ? 'done' : 'partial'
    const lines = rx.lines.map((l) => (l.id === lineId ? { ...l, dispensedQty: dispensed, status, outstandingNote: status === 'partial' ? `${line.qty - dispensed} outstanding` : '' } : l))
    const complete = lines.every((l) => ['done', 'cancelled', 'out_of_stock'].includes(l.status))
    const rxAfter = { ...rx, lines, status: complete ? 'complete' : 'partial', updatedAt: now }
    await tx.objectStore('prescriptions').put(rxAfter)
    await this._enqueue(tx, { entity: 'prescriptions', op: 'update', recordId: rx.id, payload: rxAfter })
    const nextVisit = { ...visit, charges, updatedAt: now }
    if (complete && visit.status === 'at_pharmacy') nextVisit.status = 'at_cashier'
    await tx.objectStore('visits').put(nextVisit)
    await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: visit.id, payload: nextVisit })
    await this._auditIn(tx, 'drug.dispensed_untracked', `${name} x${qty} · ${rx.patientName}`, { actorId: actor.id, after: { note: 'Stock not recorded', flags: flags.length, approvals } })
    for (const override of approvals.overrides || []) {
      await this._auditIn(tx, `override.${override.kind}`, `${name} · ${rx.patientName} · ${override.message}`, {
        actorId: override.approverId || actor.id,
        after: { alert: override.message, kind: override.kind, reason: override.reason || '', approvedBy: override.by, dispensedBy: actor.name },
      })
    }
    await tx.done
    emitChange(['prescriptions', 'visits', 'products', 'stock_movements', 'dispensings', 'audit_log'])
    return { records: [d], given: qty, short: 0 }
  }

  // The pharmacy cannot supply a line (no usable stock, e.g. only expired batches): close it with a
  // reason so the prescription can finish and the prescriber and patient know to source it elsewhere.
  async markLineOutOfStock({ prescriptionId, lineId, reason, actor }) {
    if (String(reason || '').trim().length < 3) throw new Error('Give a reason, for example "Only expired stock; patient to buy elsewhere".')
    const db = await getDB()
    const tx = db.transaction(['prescriptions', 'visits', 'audit_log', 'outbox'], 'readwrite')
    const rx = await tx.objectStore('prescriptions').get(prescriptionId)
    const line = rx?.lines?.find((item) => item.id === lineId)
    if (!rx || rx.hospitalId !== this.hospitalId || !line || ['done', 'cancelled', 'out_of_stock'].includes(line.status)) {
      tx.abort()
      throw new Error('This line can no longer be marked out of stock.')
    }
    const visit = await tx.objectStore('visits').get(rx.visitId)
    if ((visit?.charges || []).some((c) => c.prescriptionId === prescriptionId && c.lineId === lineId && !c.dispensingId)) {
      tx.abort()
      throw new Error('Cancel the cashier charge for this line first.')
    }
    const now = new Date().toISOString()
    const remaining = line.qty - (line.dispensedQty || 0)
    const lines = rx.lines.map((l) => (l.id === lineId ? { ...l, status: 'out_of_stock', outstandingNote: `${remaining} not supplied: ${reason.trim()}`, outOfStock: { reason: reason.trim(), by: actor.name, at: now } } : l))
    const complete = lines.every((l) => ['done', 'cancelled', 'out_of_stock'].includes(l.status))
    const anyGiven = lines.some((l) => (l.dispensedQty || 0) > 0)
    const rxAfter = { ...rx, lines, status: complete ? (anyGiven ? 'complete' : 'not_supplied') : rx.status, updatedAt: now }
    await tx.objectStore('prescriptions').put(rxAfter)
    await this._enqueue(tx, { entity: 'prescriptions', op: 'update', recordId: rx.id, payload: rxAfter })
    if (complete && visit?.status === 'at_pharmacy') {
      const nextVisit = { ...visit, status: 'at_cashier', updatedAt: now }
      await tx.objectStore('visits').put(nextVisit)
      await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: visit.id, payload: nextVisit })
    }
    await this._auditIn(tx, 'pharmacy.marked_out_of_stock', `${line.drugName} · ${rx.patientName} · ${reason.trim()}`, { actorId: actor.id })
    await tx.done
    emitChange(['prescriptions', 'visits', 'audit_log'])
    return rxAfter
  }

  async returnDispensing({ dispensingId, qty, reason, disposition, actor }) {
    const db = await getDB()
    const tx = db.transaction(['dispensings', 'visits', 'products', 'batches', 'stock_movements', 'audit_log', 'outbox'], 'readwrite')
    const d = await tx.objectStore('dispensings').get(dispensingId)
    const product = await tx.objectStore('products').get(d.productId)
    const now = new Date().toISOString()
    const after = { ...d, returnedQty: (d.returnedQty || 0) + qty, updatedAt: now }
    await tx.objectStore('dispensings').put(after)
    await this._enqueue(tx, { entity: 'dispensings', op: 'update', recordId: d.id, payload: after })

    const all = await tx.objectStore('batches').index('by_product').getAll(product.id)
    const stockBefore = all.reduce((sum, b) => sum + (b.balance || 0), 0)
    const batch = all.find((b) => b.id === d.batchId)
    if (disposition === 'restock' && batch) {
      const restored = { ...batch, balance: batch.balance + qty, updatedAt: now }
      await tx.objectStore('batches').put(restored)
      await this._enqueue(tx, { entity: 'batches', op: 'update', recordId: restored.id, payload: restored })
      await this._putMovement(tx, product, {
        batchId: batch.id, batchNo: batch.batchNo, type: 'return', qty,
        batchBefore: batch.balance, batchAfter: restored.balance, stockBefore, stockAfter: stockBefore + qty,
      }, { staffId: actor.id, staffName: actor.name, reason, ref: d.patientName })
      await this._setProductTotal(tx, product, stockBefore + qty)
    } else {
      await this._putMovement(tx, product, {
        batchId: d.batchId, batchNo: d.batchNo, type: disposition === 'expired' ? 'return_expired' : 'return_damaged', qty: 0,
        batchBefore: batch?.balance ?? null, batchAfter: batch?.balance ?? null, stockBefore, stockAfter: stockBefore,
        note: `${qty} returned and not restocked`,
      }, { staffId: actor.id, staffName: actor.name, reason, ref: d.patientName })
    }

    const visit = await tx.objectStore('visits').get(d.visitId)
    const credit = { id: uuid(), type: 'pharmacy', label: `Return: ${d.drugName}`, qty: -qty, unitPrice: d.unitPrice, at: now, dispensingId: d.id }
    const nextVisit = { ...visit, charges: [...(visit.charges || []), credit], updatedAt: now }
    await tx.objectStore('visits').put(nextVisit)
    await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: visit.id, payload: nextVisit })

    await this._auditIn(tx, 'drug.returned', `${d.drugName} x${qty} · ${d.patientName}`, {
      actorId: actor.id, reason, after: { disposition },
    })
    await tx.done
    emitChange(['dispensings', 'visits', 'products', 'batches', 'stock_movements', 'audit_log'])
  }

  async ensureBatches() {
    const db = await getDB()
    const products = await db.getAll('products')
    const batches = await db.getAll('batches')
    const has = new Set(batches.map((b) => b.productId))
    const now = new Date().toISOString()
    const changes = []
    for (const p of products) {
      if (has.has(p.id)) continue
      const units = Number(p.quantity) || 0
      const batch = {
        id: uuid(), hospitalId: p.hospitalId, branchId: p.branchId ?? null, productId: p.id,
        batchNo: p.batch || 'OPENING', mfgDate: null, expiry: p.expiry || null,
        received: units, balance: units, cost: p.costPrice || 0, price: p.price || 0, supplier: '',
        receivedBy: null, receivedByName: 'Opening balance', receivedAt: now, createdAt: now, updatedAt: now,
      }
      changes.push({ entity: 'batches', op: 'create', record: batch })
      changes.push({
        entity: 'stock_movements', op: 'create',
        record: {
          id: uuid(), hospitalId: p.hospitalId, branchId: p.branchId ?? null, productId: p.id, productName: p.name,
          batchId: batch.id, batchNo: batch.batchNo, type: 'opening', qty: units,
          batchBefore: 0, batchAfter: units, stockBefore: 0, stockAfter: units,
          staffId: null, staffName: 'Opening balance', ref: '', reason: '', at: now,
        },
      })
      if (p.initialStock == null) {
        changes.push({
          entity: 'products', op: 'update',
          record: {
            ...p, initialStock: units,
            thresholdOverride: p.reorderLevel > 0 ? p.reorderLevel : null,
            updatedAt: now,
          },
        })
      }
    }
    if (changes.length) await this._commit(changes)
  }

  _audit(action, ref, extra = {}) {
    return {
      id: uuid(),
      hospitalId: this.hospitalId,
      branchId: this.branchId,
      action,
      ref,
      at: new Date().toISOString(),
      ...extra,
    }
  }

  // ---------------------------------------------------------- theatre
  // Staff cases sync after the linked visit. Demo cases stay local.
  async bookSurgery({ surgery, fees = {}, actor }) {
    const db = await getDB()
    const tx = db.transaction(['surgeries', 'visits', 'patients', 'audit_log', 'outbox'], 'readwrite')
    const patient = await tx.objectStore('patients').get(surgery.patientId)
    if (!patient) { tx.abort(); throw new Error('Choose a patient.') }
    if (!String(surgery.procedure || '').trim()) { tx.abort(); throw new Error('Enter the planned procedure.') }
    const now = new Date().toISOString()
    const visits = await tx.objectStore('visits').index('by_hospital').getAll(this.hospitalId)
    let visit = visits.filter((v) => v.patientId === patient.id && v.status !== 'closed').sort((a, b) => String(b.openedAt).localeCompare(String(a.openedAt)))[0]
    const id = uuid()
    const record = {
      status: 'booked', urgency: 'elective', preOp: {}, who: {}, milestones: {}, events: [], items: [], counts: {}, opNote: {}, recovery: { obs: [] },
      ...surgery, id, revision:1,hospitalId: this.hospitalId, branchId: visit?.branchId ?? this.branchId,
      patientName: patient.fullName, dibiaId: patient.dibiaId, sex: patient.sex, allergies: patient.allergies || '',
      bookedBy: actor.userId, bookedByName: actor.name, createdAt: now, updatedAt: now,
    }
    const lines = bookingCharges(record, fees).map((c) => ({ ...c, id: uuid(), at: now }))
    if (!visit) {
      visit = { id: uuid(), visitNo: newVisitNo(), type: 'outpatient', status: 'at_cashier', charges: [], route: { department: 'Theatre', doctor: record.surgeonName || '' }, theatreOnly: true,
        patientId: patient.id, patientName: patient.fullName, dibiaId: patient.dibiaId, hospitalId: this.hospitalId, branchId: record.branchId,
        openedBy: actor.userId, openedAt: now, createdAt: now }
    }
    const nextVisit = { ...visit, charges: [...(visit.charges || []), ...lines], updatedAt: now }
    record.visitId = visit.id
    record.visitNo = visit.visitNo
    record.events = [{ id: uuid(), at: now, kind: 'booked', text: `Booked for ${record.procedure}`, by: actor.name }]
    await tx.objectStore('surgeries').put(record)
    await tx.objectStore('visits').put(nextVisit)
    await this._enqueue(tx, { entity: 'visits', op: visits.some((v) => v.id === visit.id) ? 'update' : 'create', recordId: nextVisit.id, payload: nextVisit })
    if(this.hospitalId!=='hosp_demo') await this._enqueue(tx,{entity:'surgeries',op:'create',recordId:id,payload:record})
    await this._auditIn(tx, 'surgery.booked', `${patient.fullName} · ${record.procedure}`, { actorId: actor.userId, patientId: patient.id, kind: 'change', after: { scheduledAt: record.scheduledAt, fees: lines.reduce((t, l) => t + l.unitPrice, 0) } })
    await tx.done
    emitChange(['surgeries', 'visits', 'audit_log'])
    return record
  }

  // Every theatre change is one audit entry and one line on the case timeline.
  async updateSurgery(id, change, { actor, action = 'surgery.updated', text }) {
    const db = await getDB()
    const tx = db.transaction(['surgeries', 'audit_log', 'outbox'], 'readwrite')
    const existing = await tx.objectStore('surgeries').get(id)
    if (!existing) { tx.abort(); throw new Error('Surgery not found') }
    const patch = typeof change === 'function' ? change(existing) : change
    if (patch.status && patch.status !== existing.status && patch.status !== 'cancelled') {
      if (patch.status !== nextStage(existing.status)) { tx.abort(); throw new Error('Move one stage at a time.') }
      const blockers = stageBlockers({ ...existing, ...patch }, patch.status)
      if (blockers.length) { tx.abort(); throw new Error(blockers[0]) }
    }
    const now = new Date().toISOString()
    const events = text ? [...(existing.events || []), { id: uuid(), at: now, kind: action.replace('surgery.', ''), text, by: actor.name }] : existing.events
    const record = { ...existing, ...patch, events, id,revision:(existing.revision||0)+1, updatedAt: now }
    await tx.objectStore('surgeries').put(record)
    if(this.hospitalId!=='hosp_demo') await this._enqueue(tx,{entity:'surgeries',op:'update',recordId:id,payload:record})
    await this._auditIn(tx, action, `${existing.patientName} · ${existing.procedure}`, { actorId: actor.userId, patientId: existing.patientId, kind: 'change', ...(text ? { reason: text } : {}) })
    await tx.done
    emitChange(['surgeries', 'audit_log'])
    return record
  }

  // Items used in theatre: taken from stock (expired never) and billed at once.
  async addTheatreItem({ surgeryId, productId, name, qty, unitPrice, actor }) {
    qty = Number(qty)
    if (!Number.isInteger(qty) || qty < 1) throw new Error('Enter a whole quantity.')
    const db = await getDB()
    const tx = db.transaction(['surgeries', 'visits', 'products', 'batches', 'stock_movements', 'audit_log', 'outbox'], 'readwrite')
    const surgery = await tx.objectStore('surgeries').get(surgeryId)
    if (!surgery) { tx.abort(); throw new Error('Surgery not found') }
    const product = productId ? await tx.objectStore('products').get(productId) : null
    const now = new Date().toISOString()
    let shortfall = 0
    let price = Number(unitPrice) || 0
    if (product) {
      const stock = await this._drawFefo(tx, product, qty)
      shortfall = stock.shortfall
      await this._commitDraws(tx, product, stock.all, stock.draws, 0, { type: 'dispense', staffId: actor.userId, staffName: actor.name, ref: `Theatre · ${surgery.patientName}` })
      price = price || stock.draws[0]?.batch.price || product.price || 0
    }
    const label = product?.name || String(name || '').trim()
    if (!label) { tx.abort(); throw new Error('Choose or type the item used.') }
    const charge = { id: uuid(), type: 'surgery', part: 'item', label: `Theatre: ${label}`, qty, unitPrice: price, taxClass: product ? productTaxClass(product) : 'zero_rated', at: now, surgeryId }
    const visit = await tx.objectStore('visits').get(surgery.visitId)
    if (visit) {
      const nextVisit = { ...visit, charges: [...(visit.charges || []), charge], updatedAt: now }
      await tx.objectStore('visits').put(nextVisit)
      await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: nextVisit.id, payload: nextVisit })
    }
    const item = { id: charge.id, productId: product?.id || null, name: label, qty, unitPrice: price, at: now, by: actor.name, shortfall }
    const note = `Used ${qty} × ${label}${shortfall ? ` (${shortfall} not in stock records)` : ''}`
    const updatedCase={...surgery}
    updatedCase.revision=(surgery.revision || 0)+1
    updatedCase.items=[...(surgery.items || []),item]
    updatedCase.events=[...(surgery.events || []),{id:uuid(),at:now,kind:'item',text:note,by:actor.name}]
    updatedCase.updatedAt=now
    await tx.objectStore('surgeries').put(updatedCase)
    if(this.hospitalId!=='hosp_demo') await this._enqueue(tx,{entity:'surgeries',op:'update',recordId:surgeryId,payload:updatedCase})
    await this._auditIn(tx, 'surgery.item_used', `${surgery.patientName} · ${label}`, { actorId: actor.userId, patientId: surgery.patientId, kind: 'change', after: { qty, unitPrice: price } })
    await tx.done
    emitChange(['surgeries', 'visits', 'products', 'batches', 'stock_movements', 'audit_log'])
    return item
  }

  // Opening a record is logged like a change (NDPA: who saw a patient's data).
  async logRecordView({ recordType, recordId, patientId, patientName, label, actor }) {
    if (!actor?.userId || !recordId) return null
    const record = this._audit('record.viewed', `${patientName || 'Patient'} · ${label || recordType}`, {
      actorId: actor.userId, kind: 'view', recordType, recordId, patientId: patientId || null,
      actorName: actor.name || '', actorRoles: actor.roles || [],
    })
    await this._commit([{ entity: 'audit_log', op: 'create', record }])
    return record
  }

  async registerPatient({ patient, visit, actorId, appointment }) {
    const now = new Date().toISOString()
    const isNew = !patient.id
    const p = isNew
      ? {
          id: uuid(),
          dibiaId: newDibiaId(),
          ...patient,
          hospitalId: this.hospitalId,
          createdAt: now,
          updatedAt: now,
        }
      : patient
    const v = {
      id: uuid(),
      visitNo: newVisitNo(),
      status: 'waiting',
      type: 'outpatient',
      charges: [],
      ...visit,
      patientId: p.id,
      patientName: p.fullName,
      dibiaId: p.dibiaId,
      hospitalId: this.hospitalId,
      branchId: visit.branchId ?? this.branchId,
      openedBy: actorId,
      openedAt: now,
      createdAt: now,
      updatedAt: now,
    }
    const changes = []
    if (isNew) changes.push({ entity: 'patients', op: 'create', record: p })
    if(appointment)v.appointmentId=appointment.id
    changes.push({ entity: 'visits', op: 'create', record: v })
    if(appointment)changes.push({entity:'appointments',op:'update',record:{...appointment,status:'arrived',revision:appointment.revision+1,visitId:v.id,updatedAt:now}})
    changes.push({
      entity: 'audit_log',
      op: 'create',
      record: this._audit(isNew ? 'patient.registered' : 'visit.opened', `${p.fullName} · ${v.visitNo}`, { actorId }),
    })
    await this._commit(changes)
    return { patient: p, visit: v }
  }

  async updateVisit(id, patch, { actorId, action = 'visit.updated', ref } = {}) {
    const db = await getDB()
    const existing = await db.get('visits', id)
    if (!existing) throw new Error('Visit not found')
    const unsigned = patch.status === 'closed' && existing.status !== 'closed' && unsignedNoteBlocksClose(existing, patch.closedReason)
    if (unsigned) throw new Error(unsigned)
    const record = { ...existing, ...patch, id, updatedAt: new Date().toISOString() }
    const before = {}
    const after = {}
    for (const key of Object.keys(patch)) {
      before[key] = existing[key]
      after[key] = patch[key]
    }
    await this._commit([
      { entity: 'visits', op: 'update', record },
      {
        entity: 'audit_log',
        op: 'create',
        record: this._audit(action, ref || `${existing.patientName} · ${existing.visitNo}`, { actorId, before, after }),
      },
    ])
    return record
  }

  // Clinical demo records belong to the existing visit and never enter the live sync queue.
  async recordDemoClinical({ visitId, revision, actorId, action, change }) {
    if(action==='clinical.team_requested'&&(!hmsDemoModeEnabled()||this.hospitalId!=='hosp_demo'))throw Error('Demo only.')
    const db = await getDB()
    const tx = db.transaction(['visits','staff','staff_roles','hospitals','audit_log','outbox'],'readwrite')
    const visits = tx.objectStore('visits')
    const visit = await visits.get(visitId)
    const staff = tx.objectStore('staff')
    const actor = await staff.get(actorId) || (await staff.index('by_hospital').getAll(this.hospitalId)).find(s=>s.authUserId===actorId)
    const links = actor ? await tx.objectStore('staff_roles').index('by_staff').getAll(actor.id) : []
    const role = action === 'clinical.result' ? 'laboratory_technician' :
      ['clinical.handover_acknowledged', 'clinical.triage_handover'].includes(action) ? 'nurse' : 'doctor'
    const branchId = this.branchId || actor?.branchId
    if (!visit || visit.hospitalId !== this.hospitalId || actor?.hospitalId !== this.hospitalId ||
        actor.active === false || (branchId && visit.branchId !== branchId) ||
        !links.some((link) => link.role === role)) {
      throw new Error('You do not have access to update this visit.')
    }
    const hospital = await tx.objectStore('hospitals').get(this.hospitalId)
    const assigned = canReviewVisit(visit, actor, routingDepartments(hospitalConfig(hospital)))
    if ((role === 'doctor' && !assigned) || (visit.status === 'closed' && action !== 'clinical.addendum' && action !== 'clinical.result')) {
      throw new Error('This visit is no longer available for that action.')
    }
    const clinical = visit.clinical || {}
    if ((clinical.revision || 0) !== revision) {
      throw new Error('The clinical record changed. Reopen the visit to review the latest version.')
    }
    const at = new Date().toISOString()
    const entry = { id: uuid(), at, authorId: actorId, author: actor.name }
    if (action === 'clinical.triage_handover' && (visit.type === 'inpatient' || clinical.consultation)) {
      throw new Error('This visit has already been seen by the doctor.')
    }
    const { status = visit.status, vitals, ...next } = change(clinical, entry)
    if (role === 'doctor' && !visit.route?.doctorId && !visit.route?.doctor && visit.clinical?.draft?.authorId &&
        visit.clinical.draft.authorId !== actorId) {
      throw new Error('Another doctor has started this consultation. Review the assignment in Queue.')
    }
    // Only nursing triage, or the doctor recording vitals (no nurse on shift), may replace the visit's vitals.
    const nextVitals = ['clinical.triage_handover', 'clinical.vitals_recorded'].includes(action) && vitals ? { vitals } : {}
    const record = { ...visit, ...nextVitals, status, clinical: { ...clinical, ...next, revision: revision + 1 }, updatedAt: at }
    if(this.hospitalId!=='hosp_demo') await this._enqueue(tx,{entity:'visits',op:'update',recordId:visitId,payload:record})
    await visits.put(record)
    await tx.objectStore('audit_log').put({
      ...this._audit(action, visit.visitNo, { actorId }), branchId: visit.branchId, at,
    })
    await tx.done
    if(action==='clinical.team_requested')requestsChannel?.postMessage('refresh')
    emitChange(['visits', 'audit_log'])
    return record
  }

  async respondDemoRequest(id,revision,requestId,actorId,decision,note){
    if(!hmsDemoModeEnabled()||this.hospitalId!=='hosp_demo'||!this.branchId||this.reader?.sub!==actorId||
      this.reader.permDenies?.includes('clinical.workspace'))throw Error('Demo access required.')
    const db=await getDB()
    const tx=db.transaction(['visits','staff','staff_roles','hospitals','audit_log'],'readwrite')
    const visits=tx.objectStore('visits')
    const visit=await visits.get(id)
    const actor=await tx.objectStore('staff').get(actorId)
    const links=await tx.objectStore('staff_roles').index('by_staff').getAll(actorId)
    if(!actor||actor.active===false||[visit,actor].some(x=>x?.hospitalId!==this.hospitalId||x.branchId!==this.branchId)||
      visit.clinical?.revision!==revision)throw Error('Request changed or unavailable. Refresh the worklist.')
    const cfg=hospitalConfig(withDemoDoctor(await tx.objectStore('hospitals').get(this.hospitalId)))
    const req=visit.clinical.teamRequests?.find(r=>r.id===requestId)
    if(!req)throw Error('Request no longer available.')
    const has=role=>this.reader.roles.includes(role)&&links.some(l=>l.role===role)
    const receiver={...actor,doctor:has('doctor')&&permits(cfg.doctorPolicy,actorId,'sign'),
      lab:has('laboratory_technician')&&!this.reader.permDenies?.includes('department.write')&&!this.reader.permDenies?.includes('department.read')}
    const at=new Date().toISOString()
    const next=respond(visit,requestId,receiver,decision,note,destination(cfg.departments,req),at)
    await visits.put(next)
    await tx.objectStore('audit_log').put({...this._audit('clinical.request_response',visit.visitNo,{actorId,requestId,decision}),at,branchId:this.branchId})
    await tx.done
    requestsChannel?.postMessage('refresh')
    emitChange(['visits','audit_log'])
  }

  async correctVisitAssignment(id, route, fee, actorId) {
    const db = await getDB()
    const tx = db.transaction(['visits', 'payments', 'audit_log', 'outbox'], 'readwrite')
    const visits = tx.objectStore('visits')
    const current = await visits.get(id)
    if (!current || current.status === 'closed' || current.hospitalId !== this.hospitalId ||
        (this.branchId && current.branchId && current.branchId !== this.branchId)) {
      throw new Error('This visit is no longer available for reassignment')
    }
    const payments = await tx.objectStore('payments').index('by_visit').getAll(id)
    const charges = current.emergencyHandoff ? current.charges : consultationCharges(current.charges, route, fee, payments.length > 0)
    const record = { ...current, route, charges, updatedAt: new Date().toISOString() }
    const audit = this._audit('visit.assignment_corrected', `${current.patientName} · ${current.visitNo}`, {
      actorId, before: { route: current.route, charges: current.charges }, after: { route, charges },
    })
    await visits.put(record)
    await tx.objectStore('audit_log').put(audit)
    await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: id, payload: record })
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: audit.id, payload: audit })
    await tx.done
    emitChange(['visits', 'audit_log'])
  }

  async addCharge(visitId, charge, actorId) {
    const db = await getDB()
    const visit = await db.get('visits', visitId)
    if (!visit) throw new Error('Visit not found')
    const line = { id: uuid(), qty: 1, at: new Date().toISOString(), ...charge }
    return this.updateVisit(visitId, { charges: [...(visit.charges || []), line] }, {
      actorId,
      action: 'charge.added',
      ref: `${visit.patientName} · ${line.label}`,
    })
  }

  _checkDiagnosticScope(actor) {
    if (!this.hospitalId || actor.hospitalId !== this.hospitalId || actor.permDenies?.includes('clinical.workspace')) {
      throw new Error('Diagnostics access required.')
    }
  }

  async saveDiagnosticService(service, actor) {
    this._checkDiagnosticScope(actor)
    if (!actor.roles.includes('facility_admin')) {
      const current = await this.get('diagnostic_services',service.id)
      if (!current || current.labHeadId!==actor.userId || !actor.roles.includes('laboratory_technician')) throw Error('Assigned laboratory head required.')
      const fields=current.fields?.map((row,i)=>{
        const proposed=service.fields?.[i]
        if (row.name!==proposed?.name) throw Error('Cannot change test components.')
        return {...row,criticalLow:proposed.criticalLow,criticalHigh:proposed.criticalHigh}
      })
      service={...current,fields,escalationMinutes:service.escalationMinutes}
    }
    if (!service.name || !service.area || !Number.isSafeInteger(service.priceKobo) || service.priceKobo < 0) {
      throw new Error('Enter a service name, area and valid price.')
    }
    const db = await getDB()
    const op=await db.get('diagnostic_services',service.id) ? 'update' : 'create'
    await this._commit([{entity:'diagnostic_services',op,record:{...service,hospitalId:this.hospitalId}}])
    emitChange(['diagnostic_services'])
  }

  // A patient who comes to the lab without seeing a doctor here: a light record
  // and a lab-only visit that goes to the cashier, like a pharmacy walk-in.
  async registerLabWalkIn({ patient, referrer = {}, actor }) {
    this._checkDiagnosticScope(actor)
    if (!actor.roles.some((role) => ['facility_admin', 'laboratory_technician', 'receptionist'].includes(role))) {
      throw new Error('Laboratory intake permission required.')
    }
    const names = patient.id ? patient : patientNames(patient)
    const fullName = names.fullName?.trim()
    if (!fullName || fullName.length < 3) throw new Error("Enter the patient's full name.")
    if (!['male', 'female'].includes(patient.sex)) throw new Error("Select the patient's sex. Reference ranges depend on it.")
    if (!patient.id && !patient.dob && !patient.age) throw new Error('Enter a date of birth or an age in years.')
    const source = referrer.facility?.trim() || referrer.clinician?.trim() ? 'external' : 'walk-in'
    const base = patient.id ? patient : {
      ...names, sex: patient.sex, ...registrationContact(patient),
      dob: patient.dob || '', ageAtRegistration: patient.dob ? null : Number(patient.age),
      lightRecord: true, registeredAt: 'laboratory',
    }
    return this.registerPatient({
      patient: base,
      visit: {
        status: 'at_cashier', type: 'outpatient', labOnly: true, source,
        route: { department: 'Laboratory' },
        referrer: { clinician: referrer.clinician?.trim() || '', facility: referrer.facility?.trim() || '', phone: referrer.phone?.trim() || '' },
      },
      actorId: actor.userId,
    })
  }

  async orderDiagnostic({ id, visitId, serviceId, actor, urgency, question, diagnosis = '', specimen = '', source, details = {}, referrer = null }) {
    this._checkDiagnosticScope(actor)
    const clinician = actor.roles.includes('doctor')
    const intake = actor.roles.some((role) => ['facility_admin', 'laboratory_technician'].includes(role))
    if (source === 'clinical' ? !clinician : !intake) throw new Error('Ordering permission required.')
    if (!id || !['clinical', 'walk-in', 'external'].includes(source) || !['routine', 'urgent'].includes(urgency) || (source === 'clinical' && !question.trim())) {
      throw new Error('Enter a valid priority and clinical question or referral context.')
    }

    const db = await getDB()
    const tx = db.transaction(['diagnostic_orders','staff','diagnostic_services','visits','audit_log','outbox'], 'readwrite')
    const orders = tx.objectStore('diagnostic_orders')
    const visits = tx.objectStore('visits')
    const visit = await visits.get(visitId)
    if (!visit || visit.hospitalId !== this.hospitalId || visit.status === 'closed' ||
        ((this.branchId || actor.branchId) && visit.branchId !== (actor.branchId || this.branchId))) {
      throw new Error('Select an open visit in your branch.')
    }
    const clinicianRecord=visit.route?.doctorId && await tx.objectStore('staff').get(visit.route.doctorId)
    const assigned = visit.route?.doctorId ? (visit.route.doctorId === actor.userId || clinicianRecord?.authUserId===actor.userId)
      : visit.route?.doctor ? visit.route.doctor === actor.name : visit.status === 'with_doctor'
    if (source === 'clinical' && !assigned) throw new Error('Order from your assigned visit.')
    const existing = await orders.get(id)
    if (existing) {
      if (existing.visitId !== visitId || existing.service.id !== serviceId || existing.history[0].by !== actor.userId) {
        throw new Error('This order identifier is already in use.')
      }
      return existing
    }
    const configured = await tx.objectStore('diagnostic_services').get(`${this.hospitalId}:${serviceId}`)
    const base = diagnosticServices.find((item) => item.id === serviceId)
    const service = configured ? { ...base, ...configured, id: serviceId } : base
    if (!service || service.active === false) throw new Error('This service is unavailable. Choose an active service.')
    const missing = missingRequestDetails(service, details)
    if (missing.length) throw new Error(`Complete the request form: ${missing.join(', ')}.`)
    const cleanDetails = Object.fromEntries(Object.entries(details).map(([key, value]) => [key, String(value ?? '').trim().slice(0, 500)]).filter(([, value]) => value))
    const number = studyNumber(service, id, cleanDetails.xrayNo, source)
    if (number) cleanDetails.xrayNo = number
    const ref = referrer || visit.referrer || null

    const at = new Date().toISOString()
    const order = {
      id, hospitalId: visit.hospitalId, branchId: visit.branchId, visitId, patientId: visit.patientId,
      patientName: visit.patientName, dibiaId: visit.dibiaId, visitNo: visit.visitNo,
      admissionId: visit.admission?.id || null, admittedAt: visit.admission?.admittedAt || null,
      encounterId: visit.encounterId || null, service, source, location: service.location || 'Shared Diagnostics desk',
      clinicianId: source === 'clinical' ? actor.userId : null,
      clinicianName: source === 'clinical' ? actor.name : null,
      urgency, question: question.trim() || ('Requested service — ' + service.name), diagnosis: diagnosis.trim().slice(0, 240),
      requestedSpecimen: service.kind !== 'study' ? (cleanDetails.specimen || specimen.trim()).slice(0, 160) : '',
      requestDetails: cleanDetails,
      referrer: ref && (ref.clinician || ref.facility) ? { clinician: ref.clinician || '', facility: ref.facility || '', phone: ref.phone || '' } : null,
      status: 'ordered', revision: 1,
      createdAt: at, updatedAt: at, releases: [], history: [{ action: 'ordered', by: actor.userId, name: actor.name, at }],
    }
    const charge = {
      id, diagnosticOrderId: id, serviceId: service.id, type: 'diagnostics', label: service.name,
      department: service.area, source: 'diagnostics', qty: 1, unitPrice: service.priceKobo / 100, taxClass: chargeTaxClass({ type: 'diagnostics', taxClass: service.taxClass }),
      doctorId: order.clinicianId, doctorName: order.clinicianName, at,
    }
    const billed = { ...visit, charges: [...(visit.charges || []), charge], updatedAt: at }
    const audit = this._audit('diagnostics.ordered', id, { actorId: actor.userId })
    await orders.add(order)
    await visits.put(billed)
    if(this.hospitalId!=='hosp_demo'){
      await this._enqueue(tx,{entity:'visits',op:'update',recordId:visit.id,payload:billed})
      await this._enqueue(tx,{entity:'diagnostic_orders',op:'create',recordId:id,payload:order})
    }
    await tx.objectStore('audit_log').put(audit)
    await tx.done
    emitChange(['diagnostic_orders', 'visits', 'audit_log'])
    return order
  }

  async updateDiagnostic(orderId, revision, action, input, actor) {
    this._checkDiagnosticScope(actor)
    const roles = actor.roles
    const verifier = roles.includes('facility_admin')
    if (!verifier && (!roles.includes('laboratory_technician') || ['approveCredit','sign', 'release', 'amend', 'return', 'cancel'].includes(action))) {
      throw new Error('This action requires Diagnostics authorisation.')
    }
    const db = await getDB()
    const tx = db.transaction(['diagnostic_orders','audit_log','visits','hospitals','payments','outbox'], 'readwrite')
    const store = tx.objectStore('diagnostic_orders')
    const order = await store.get(orderId)
    if (!order || order.hospitalId !== this.hospitalId ||
        ((actor.branchId || this.branchId) && order.branchId !== (actor.branchId || this.branchId))) {
      throw new Error('Order is unavailable in your branch.')
    }
    if (order.revision !== revision) throw new Error('Order changed. Reopen it and review the latest version.')
    const context={...order}
    if (['collect','arrive','refer'].includes(action)) {
      const visit=await tx.objectStore('visits').get(order.visitId)
      if (!visit || visit.hospitalId!==this.hospitalId || visit.patientId!==order.patientId) throw Error('Visit unavailable.')
      const config=hospitalConfig(await tx.objectStore('hospitals').get(this.hospitalId))
      context.emergency=!!(visit.route?.emergency || visit.emergencyHandoff || order.urgency==='emergency')
      context.paymentRequired=order.service.kind==='study' ? config.imagingPrepay : config.laboratoryPrepay
      if (context.paymentRequired && !context.emergency && !order.creditApproval) {
        const payments=await tx.objectStore('payments').index('by_visit').getAll(visit.id)
        context.paid=visit.charges?.some(c=>c.id===order.id) && settlement(visit,payments.filter(p=>p.hospitalId===this.hospitalId),config).balance===0
      }
    }
    const next = advanceDiagnostic(context, action, input, actor, new Date().toISOString(), uuid())
    delete next.paymentRequired
    delete next.paid
    delete next.emergency
    if (action === 'cancel') {
      const visits = tx.objectStore('visits')
      const visit = await visits.get(order.visitId)
      const charge = visit?.charges?.find((item) => item.id === order.id)
      if (!charge) throw new Error('The original charge is missing. Reconcile the bill before cancelling.')
      const reversal = { ...charge, id: `${order.id}:cancel`, unitPrice: -charge.unitPrice, at: next.updatedAt }
      const adjusted={ ...visit, charges: [...visit.charges, reversal], updatedAt: next.updatedAt }
      await visits.put(adjusted)
      if(this.hospitalId!=='hosp_demo') await this._enqueue(tx,{entity:'visits',op:'update',recordId:visit.id,payload:adjusted})
    }
    await store.put(next)
    if(this.hospitalId!=='hosp_demo') await this._enqueue(tx,{entity:'diagnostic_orders',op:'update',recordId:orderId,payload:next})
    await tx.objectStore('audit_log').put(this._audit('diagnostics.' + action, orderId, { actorId: actor.userId }))
    await tx.done
    emitChange(['diagnostic_orders', 'audit_log', 'visits'])
    return next
  }

  async recordPayment({ visit, tendered, methods, lines, totals, balanceAfter = 0, actorId, cashierName, note, config, expectedBalance, advance = false, pending = false }) {
    const now = new Date().toISOString()
    const amount = methods.reduce((sum, m) => sum + (Number(m.amount) || 0), 0)
    const record = {
      id: uuid(),
      ...(!pending && methods.length===1 && methods[0].method==='cash' ? cashReceipt(tendered,amount) : {}),
      receiptNo: pending ? null : newReceiptNo(),
      type: pending ? 'pending' : 'payment',
      status: pending ? 'pending' : 'completed',
      visitId: visit.id,
      visitNo: visit.visitNo,
      patientId: visit.patientId,
      patientName: visit.patientName,
      dibiaId: visit.dibiaId,
      hospitalId: this.hospitalId,
      branchId: visit.branchId ?? this.branchId,
      methods,
      amount,
      lines,
      totals,
      balanceAfter,
      cashierId: actorId,
      cashierName,
      note: note || '',
      createdAt: now,
      updatedAt: now,
    }
    await this._commitPayment(record, 'create', this._audit(pending ? 'payment.pending' : 'payment.recorded', `${record.receiptNo || record.id} · ${visit.patientName}`, { actorId, amount }), async (tx, existing) => {
      const latest = await tx.objectStore('visits').get(visit.id)
      if (!latest || latest.hospitalId !== this.hospitalId) throw new Error('Visit not found.')
      const bill = settlement(latest, existing, config)
      if (bill.balance !== expectedBalance || !Number.isFinite(amount) || amount <= 0 || (advance ? bill.total !== 0 || latest.status === 'closed' : amount > bill.balance)) {
        throw new Error('The bill balance changed. Review it before collecting again.')
      }
      const refs = methods.filter((entry) => entry.reference).map((entry) => entry.reference.trim().toLowerCase())
      if (new Set(refs).size !== refs.length || existing.some((payment) => (payment.methods || []).some((entry) => refs.includes(entry.reference?.trim().toLowerCase())))) {
        throw new Error('This transaction reference is already on the bill. Check its payment history.')
      }
      if (pending && existing.some((payment) => payment.type === 'pending')) throw new Error('This bill already has a pending payment.')
      record.lines = bill.lines
      record.totals = { subtotal: bill.subtotal, vat: bill.vat, vatRate: bill.vatRate, vatMode: bill.vatMode, total: bill.total, byClass: bill.byClass }
      record.balanceAfter = advance || pending ? bill.balance : Math.round((bill.balance - amount) * 100) / 100
      // Paid in full and nothing else to do here: the patient moves to Pending discharge by
      // itself, so Reception does not have to track it.
      if (!advance && !pending && record.balanceAfter <= 0 && readyToLeaveAfterPayment(latest)) {
        const moved = { ...latest, status: 'pending_discharge', updatedAt: now }
        await tx.objectStore('visits').put(moved)
        await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: moved.id, payload: moved })
      }
    })
    return record
  }

  async _commitPayment(record, op, audit, validate) {
    const db = await getDB()
    const tx = db.transaction(['visits', 'payments', 'audit_log', 'outbox'], 'readwrite')
    const payments = tx.objectStore('payments')
    const existing = await payments.index('by_visit').getAll(record.visitId)
    if (existing.some((payment) => payment.syncConflict)) throw new Error('Accounts must reconcile the payment flagged on this visit before another entry is recorded.')
    await validate(tx, existing)
    record.priorPaymentIds = existing.filter((p) => p.type !== 'pending' && !p.syncConflict).map((p) => p.id).sort()
    await payments.add(record)
    await this._enqueue(tx, { entity: 'payments', op, recordId: record.id, payload: record })
    await tx.objectStore('audit_log').add(audit)
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: audit.id, payload: audit })
    await tx.done
    emitChange(['payments', 'audit_log', 'visits'])
  }

  async confirmPendingPayment({ id, config, actorId, cashierName }) {
    const db = await getDB()
    const tx = db.transaction(['visits', 'payments', 'audit_log', 'outbox'], 'readwrite')
    const payments = tx.objectStore('payments')
    const pending = await payments.get(id)
    if (pending?.hospitalId !== this.hospitalId || pending?.type !== 'pending') {
      throw new Error('This payment is no longer awaiting confirmation.')
    }
    const visit = await tx.objectStore('visits').get(pending.visitId)
    if (!visit || visit.hospitalId !== this.hospitalId) throw new Error('Visit not found.')
    const existing = await payments.index('by_visit').getAll(visit.id)
    if (existing.some((payment) => payment.syncConflict)) throw new Error('Accounts must reconcile the payment flagged on this visit before confirming another entry.')
    const { lines, balance, ...bill } = settlement(visit, existing, config)
    if (pending.amount > balance || config.paymentMethods[pending.methods[0].method] === false) {
      throw new Error('The bill or allowed payment methods changed. Ask accounts to reconcile this payment.')
    }
    const now = new Date().toISOString()
    const record = {
      ...pending,
      type: 'payment',
      status: 'completed',
      receiptNo: newReceiptNo(),
      methods: pending.methods.map((method) => ({ ...method, verification: 'manual' })),
      lines,
      totals: { subtotal: bill.subtotal, vat: bill.vat, vatRate: bill.vatRate, vatMode: bill.vatMode, total: bill.total, byClass: bill.byClass },
      balanceAfter: Math.round((balance - pending.amount) * 100) / 100,
      priorPaymentIds: existing.filter((p) => p.type !== 'pending' && !p.syncConflict).map((p) => p.id).sort(),
      pendingAt: pending.createdAt,
      pendingBy: pending.cashierId,
      cashierId: actorId,
      cashierName,
      createdAt: now,
      updatedAt: now,
    }
    const audit = this._audit('payment.confirmed', `${record.receiptNo} · ${visit.patientName}`, { actorId, amount: record.amount })
    await payments.put(record)
    await this._enqueue(tx, { entity: 'payments', op: 'update', recordId: id, payload: record })
    if (record.balanceAfter <= 0 && readyToLeaveAfterPayment(visit)) {
      const moved = { ...visit, status: 'pending_discharge', updatedAt: now }
      await tx.objectStore('visits').put(moved)
      await this._enqueue(tx, { entity: 'visits', op: 'update', recordId: moved.id, payload: moved })
    }
    await tx.objectStore('audit_log').put(audit)
    await this._enqueue(tx, { entity: 'audit_log', op: 'create', recordId: audit.id, payload: audit })
    await tx.done
    emitChange(['payments', 'audit_log', 'visits'])
    return record
  }

  async recordRefund({ payment, amount, method, reason, actorId, cashierName, reversal = false }) {
    const now = new Date().toISOString()
    const record = {
      id: uuid(),
      receiptNo: newReceiptNo(),
      type: 'refund',
      reversal,
      refundOf: payment.id,
      refundOfNo: payment.receiptNo,
      visitId: payment.visitId,
      visitNo: payment.visitNo,
      patientId: payment.patientId,
      patientName: payment.patientName,
      dibiaId: payment.dibiaId,
      hospitalId: this.hospitalId,
      branchId: payment.branchId,
      methods: [{ method, amount }],
      amount,
      reason,
      cashierId: actorId,
      cashierName,
      createdAt: now,
      updatedAt: now,
    }
    await this._commitPayment(record, 'create', this._audit('payment.refunded', `${record.receiptNo} · ${payment.receiptNo}`, { actorId, amount, reason }), (_tx, existing) => {
      const original = existing.find((entry) => entry.id === payment.id && entry.type === 'payment' && entry.hospitalId === this.hospitalId)
      const limit = (original?.methods || []).filter((entry) => entry.method !== 'hmo').reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0)
      const refunded = existing.filter((entry) => entry.type === 'refund' && !entry.syncConflict && entry.refundOf === payment.id).reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0)
      const posLimit = (original?.methods || []).filter((entry) => entry.method === 'pos').reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0)
      const posReturned = existing.filter((entry) => entry.type === 'refund' && !entry.syncConflict && entry.refundOf === payment.id && entry.methods?.[0]?.method === 'pos').reduce((sum, entry) => sum + Math.round(entry.amount * 100), 0)
      const available = reversal ? Math.min(limit - refunded, posLimit - posReturned) : limit - refunded
      if (!Number.isFinite(amount) || amount <= 0 || Math.round(amount * 100) > available) {
        throw new Error('The refundable balance changed. Check the original receipt and refunds.')
      }
    })
    return record
  }

  // ------------------------------------------------------------- internals
  // Apply a batch of {entity, op, record} atomically and queue each for sync.
  async _commit(changes) {
    const db = await getDB()
    const stores = [...new Set([...changes.map(c=>c.entity),'patients','outbox'])]
    const tx = db.transaction(stores, 'readwrite')
    for (const { entity, op, record } of changes) {
      if (entity === 'prescriptions' && op === 'create') {
        const patient = await tx.objectStore('patients').get(record.patientId)
        if (!patient || patient.hospitalId !== this.hospitalId) throw Error('Patient unavailable.')
        enforceAllergies(patient,record.lines)
      }
      const store = tx.objectStore(entity)
      if (op === 'delete') await store.delete(record.id)
      else await store.put(record)
      await this._enqueue(tx, { entity, op, recordId: record.id, payload: record })
    }
    await tx.done
    // Notify live queries (useLiveQuery). Without this, create/update/remove
    // persist to IndexedDB but the UI never refreshes — the exact symptom of
    // "the Add button / edits don't save". The domain ops (recordSale,
    // saveStaff, …) emit their own change; this covers the generic CRUD path.
    emitChange(changes.map((c) => c.entity))
  }

  // Append one op to the outbox within an existing transaction. opId is a fresh
  // uuid — the idempotency key for THIS mutation (distinct from the record id,
  // since one record may be created then updated many times).
  async _enqueue(tx, { entity, op, recordId, payload }) {
    await tx.objectStore('outbox').add({
      opId: uuid(),
      entity,
      op,
      recordId,
      payload,
      tenantId: payload?.hospitalId || this.hospitalId || null,
      status: 'pending',
      tries: 0,
      createdAt: new Date().toISOString(),
    })
  }
}
