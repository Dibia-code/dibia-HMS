import {permits} from './shared/doctor-level.js'
import {checkBooking} from './shared/appointment.js'
import {hospitalConfig} from './hospital.js'
import {patientConflict,canDispense} from './reconcile.js'
import {clinicalWriteAllowed} from './clinical-write.js'
import {isDeepStrictEqual} from 'node:util'
import {requireVitals,ageYears} from './vital-safety.js'
import { enforceAllergies } from './interactions.js'
import { appendSyncChange, getBranch, getDomainRecord, getProfile, getStaff, listDomainRecordsAfter, query, saveDomainRecord, transaction } from './supabase-store.js'
import { canReadRecord, canReadSyncEntity, canWriteEntity, hasPermission, sanitizeSyncPayload } from './policy.js'

import {moduleWrite} from './module-write.js'
const tenantEntities = ['diagnostic_services','diagnostic_orders','surgeries','hospitals', 'branches', 'staff', 'staff_roles', 'patients', 'visits', 'appointments', 'payments', 'sales', 'products', 'batches', 'stock_movements', 'prescriptions', 'dispensings', 'refunds', 'expenses', 'customers', 'suppliers', 'purchase_orders', 'transfers', 'stock_counts', 'hmo_claims', 'devices', 'shift_reports', 'audit_log', 'complaints', 'hr_actions', 'staff_payments', 'settings']
const stableValue = (value) => Array.isArray(value) ? value.map(stableValue) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key])])) : value

async function existingBootstrapCreate(entity, tenantId, recordId, payload) {
  if (entity === 'hospitals' && recordId === tenantId) {
    return (await query('select 1 from public.tenants where id = $1', [tenantId])).rowCount > 0
  }
  if (entity === 'branches') return Boolean(await getBranch(tenantId, recordId))
  if (entity === 'staff') {
    const staff = await getStaff(tenantId, recordId)
    return Boolean(staff && (!payload.email || staff.email?.toLowerCase() === String(payload.email).toLowerCase()))
  }
  if (entity === 'staff_roles') {
    return (await query('select 1 from public.staff_roles where hospital_id=$1 and id=$2 and staff_id=$3 and role=$4', [tenantId, recordId, payload.staffId, payload.role])).rowCount > 0
  }
  return false
}

async function acknowledgeExistingCreate(opId, tenantId, actorId) {
  return transaction(async (client) => {
    await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sync:${tenantId}:${opId}`])
    const prior = await client.query('select result from public.sync_operations where op_id = $1 and hospital_id = $2', [opId, tenantId])
    if (prior.rowCount) return prior.rows[0].result || { acked: true }
    const result = { acked: true }
    await client.query('insert into public.sync_operations (op_id,hospital_id,actor_id,result) values ($1,$2,$3,$4::jsonb)', [opId, tenantId, actorId, JSON.stringify(result)])
    return result
  })
}

export async function applySupabaseSync({ tenantId, actorId, ops, allowedEntities, timestamp }) {
  const actor = await getProfile(actorId)
  if (!actor || actor.active === false || actor.tenantId !== tenantId) throw new Error('Active hospital staff session required')
  if(actor.roles.includes('doctor')) actor.staffId=(await query('select id from public.staff where hospital_id=$1 and auth_user_id=$2 and active and not is_deleted',[tenantId,actorId])).rows[0]?.id
  const roles = Array.isArray(actor.roles) ? actor.roles : []
  const grants = Array.isArray(actor.permGrants) ? actor.permGrants : []
  const denies = Array.isArray(actor.permDenies) ? actor.permDenies : []
  const admin = roles.some((role) => ['facility_admin', 'ceo_owner', 'super_admin'].includes(role))
  const pharmacyStaff = roles.some((role) => ['pharmacist', 'superintendent_pharmacist', 'pharmacy_cashier', 'dispenser', 'sales_staff'].includes(role))
  const settingsResult = await query('select value from public.hospital_settings where hospital_id=$1', [tenantId])
  const pharmacyCollectPayments = settingsResult.rows[0]?.value?.pharmacyCollectPayments !== false
  const saleProductIds = new Set(ops.filter((operation) => operation?.entity === 'sales').flatMap((operation) => (operation.payload?.items || []).map((item) => String(item.productId || ''))))
  const adminOnly = new Set(['hospitals'])
  const elevatedRoles = new Set(['general_manager','facility_admin', 'ceo_owner', 'super_admin'])
  const adminOnlyPermissions = new Set(['welfare.approve','dashboard.admin', 'staff.manage', 'settings.manage', 'subscription.manage', 'ceo.view', 'ward.support', 'collections.review', 'admissions.record'])
  const acked = []
  const rejected = []

  for (const operation of ops) {
    const opId = String(operation?.opId || '')
    const entity = String(operation?.entity || '')
    const action = operation?.op
    if (!opId || opId.length > 160 || !allowedEntities.has(entity) || !['create', 'update', 'delete'].includes(action)) {
      rejected.push({ opId, code: 'validation_error', message: 'Invalid operation or entity', retryable: false })
      continue
    }
    const recordId = String(operation.recordId || operation.payload?.id || '')
    if (!recordId || recordId.length > 200 || !operation.payload || typeof operation.payload !== 'object' || Array.isArray(operation.payload)) {
      rejected.push({ opId, code: 'validation_error', message: 'recordId is required', retryable: false })
      continue
    }
    if (operation.payload.hospitalId && operation.payload.hospitalId !== tenantId) {
      rejected.push({ opId, code: 'forbidden', message: 'Record belongs to a different hospital', retryable: false })
      continue
    }
    const blockedPharmacyCollection = !pharmacyCollectPayments && !admin && pharmacyStaff && (
      ['payments', 'sales', 'refunds'].includes(entity) ||
      (entity === 'stock_movements' && operation.payload.type === 'sale') ||
      (entity === 'batches' && action === 'update' && saleProductIds.has(String(operation.payload.productId || ''))) ||
      (entity === 'products' && action === 'update' && saleProductIds.has(recordId)) ||
      (entity === 'audit_log' && operation.payload.action === 'sale.recorded')
    )
    if (blockedPharmacyCollection) {
      rejected.push({ opId, code: 'forbidden', message: 'Pharmacy payment collection is disabled by the hospital admin', retryable: false })
      continue
    }
    if (action === 'create' && ['hospitals', 'branches', 'staff', 'staff_roles'].includes(entity) && await existingBootstrapCreate(entity, tenantId, recordId, operation.payload)) {
      const result = await acknowledgeExistingCreate(opId, tenantId, actorId)
      if (result.acked) acked.push(opId)
      else rejected.push({ opId, ...result.rejected })
      continue
    }
    if (adminOnly.has(entity) && !admin) {
      rejected.push({ opId, code: 'forbidden', message: 'Hospital admin permission is required for this record', retryable: false })
      continue
    }
    const doctorPrescription = entity === 'prescriptions' && action === 'create' &&
      operation.payload.source === 'dibia' && roles.includes('doctor')
    if (!doctorPrescription && !adminOnly.has(entity) && !canWriteEntity({ entity, operation: action, roles, grants, denies, pharmacyCollectPayments })) {
      rejected.push({ opId, code: 'forbidden', message: 'Your role does not have permission to change this record', retryable: false })
      continue
    }
    if (entity === 'payments' && (String(recordId).startsWith('TEST-') || String(operation.payload.receiptNo).trim().toUpperCase().startsWith('TEST-') || operation.payload.channel === 'patient_self_service' || operation.payload.providerReference)) {
      rejected.push({opId, code:'forbidden', message:'Provider receipts require server confirmation', retryable:false})
      continue
    }
    const can = permission => hasPermission({permission, roles, grants, denies})
    if (entity === 'visits' && can('admissions.record') && !can('queue.manage') && !can('patients.manage')) {
      const current = await getDomainRecord(tenantId,'visits',recordId)
      const next = operation.payload
      const admission = next.admission
      const protectedFields = new Set([...Object.keys(current || {}), ...Object.keys(next)])
      const changed = [...protectedFields].some(key => !['admission','type','updatedAt'].includes(key) &&
        JSON.stringify(stableValue(current?.[key] ?? null)) !== JSON.stringify(stableValue(next[key] ?? null)))
      if (changed || action !== 'update' || !current || current.status === 'closed' || !can('queue.view') ||
          next.type !== 'inpatient' || !admission?.decisionBy?.trim() || admission.placementUpdatedBy !== actorId ||
          admission.recordedBy !== (current.admission?.recordedBy || actorId) ||
          (current.admission?.admittedAt && admission.admittedAt !== current.admission.admittedAt) ||
          Object.keys(admission).some(key => !['ward','bed','recordedBy','admittedAt','decisionBy','placementUpdatedBy','placementUpdatedAt'].includes(key)
            && admission[key] !== current.admission?.[key])) {
        rejected.push({opId,code:'forbidden',message:'Only clinician-authorised admission and placement are permitted',retryable:false})
        continue
      }
    }
    const cashierOnlyFrontDesk = roles.includes('cashier') && !roles.some((role) => ['facility_admin', 'ceo_owner', 'super_admin', 'branch_manager', 'receptionist', 'doctor', 'nurse'].includes(role))
    const billingOnlyVisitEdit = entity === 'visits' && action === 'update' &&
      hasPermission({ permission: 'billing.edit', roles, grants, denies }) &&
      (cashierOnlyFrontDesk || (!hasPermission({ permission: 'patients.manage', roles, grants, denies }) && !hasPermission({ permission: 'queue.manage', roles, grants, denies })))
    if (billingOnlyVisitEdit) {
      const current = await getDomainRecord(tenantId, 'visits', recordId)
      const next = sanitizeSyncPayload(operation.payload)
      const keys = new Set([...Object.keys(current || {}), ...Object.keys(next)])
      const protectedChanges = [...keys].filter((key) => !['charges', 'updatedAt'].includes(key) && JSON.stringify(stableValue(current?.[key] ?? null)) !== JSON.stringify(stableValue(next[key] ?? null)))
      if (!current || protectedChanges.length) {
        rejected.push({ opId, code: 'forbidden', message: 'Cashier access only allows adding or removing bill items', retryable: false })
        continue
      }
    }
    if (!admin && entity === 'staff_roles' && elevatedRoles.has(operation.payload?.role)) {
      rejected.push({ opId, code: 'forbidden', message: 'Only hospital administrators can assign administrator roles', retryable: false })
      continue
    }
    if (!admin && entity === 'staff' && [...(operation.payload?.permGrants || [])].some((permission) => adminOnlyPermissions.has(permission))) {
      rejected.push({ opId, code: 'forbidden', message: 'Only hospital administrators can grant administrator permissions', retryable: false })
      continue
    }
    if (operation.payload.actorId && operation.payload.actorId !== actorId) {
      rejected.push({ opId, code: 'forbidden', message: 'Record actor does not match the signed-in staff member', retryable: false })
      continue
    }
    if (!admin && roles.includes('pharmacy_cashier') && ['sales','refunds','shift_reports'].includes(entity)) {
      const sourceId = entity === 'refunds' ? operation.payload.saleId : recordId
      const source = entity === 'refunds' || action === 'update'
        ? await getDomainRecord(tenantId, entity === 'refunds' ? 'sales' : entity,sourceId) : null
      if (operation.payload.cashierId !== actorId || ((entity === 'refunds' || action === 'update') &&
          (!source || source.cashierId !== actorId || source.branchId !== operation.payload.branchId))) {
        rejected.push({opId,code:'forbidden',message:'Only your own counter transactions are available',retryable:false})
        continue
      }
    }
    if (!admin && entity === 'payments' && operation.payload.type === 'refund' && !can('billing.refund')) {
      rejected.push({opId,code:'forbidden',message:'Refund permission required',retryable:false})
      continue
    }
    if (!admin && ['sales','refunds','shift_reports','payments'].includes(entity) &&
        ((actor.branchId && actor.branchId !== operation.payload.branchId) ||
        (action === 'create' && operation.payload.cashierId !== actorId))) {
      rejected.push({ opId, code: 'forbidden', message: 'Wrong branch or cashier', retryable:false })
      continue
    }
    const branchId = operation.payload.branchId
    if (branchId) {
      if (actor.branchId && actor.branchId !== branchId && !admin) {
        rejected.push({ opId, code: 'forbidden', message: 'Record belongs to a different branch', retryable: false })
        continue
      }
      if (!await getBranch(tenantId, branchId)) {
        rejected.push({ opId, code: 'forbidden', message: 'Branch does not belong to the signed-in hospital', retryable: false })
        continue
      }
    }

    try {
      const result = await transaction(async (client) => {
        await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sync:${tenantId}:${opId}`])
        const prior = await client.query('select result from public.sync_operations where op_id = $1 and hospital_id = $2', [opId, tenantId])
        if (prior.rowCount) return prior.rows[0].result || { acked: true }

        let payload = { ...sanitizeSyncPayload(operation.payload), id: recordId, hospitalId: tenantId, updatedAt: timestamp() }
        const doctor=roles.includes('doctor')
        const policy=settingsResult.rows[0]?.value?.doctorPolicy
        const allowed=task=>permits(policy,actorId,task)
        const restricted=()=>({rejected:{code:'doctor_level',message:'A qualified clinician must review and perform this action.',retryable:false}})
        if(doctor){
          if(entity==='prescriptions' && !allowed('prescribe'))return restricted()
          if(['diagnostic_orders','surgeries'].includes(entity) && !allowed('order'))return restricted()
          if(!allowed('sign') && entity==='patients' && action!=='delete')return restricted()
        }
        if (['diagnostic_services','diagnostic_orders','surgeries'].includes(entity)){
          try { payload=await moduleWrite(client,entity,payload,action,actor,tenantId,settingsResult.rows[0]?.value || {}) }
          catch(error){
            if(error.code)throw error
            return {rejected:{code:'clinical_conflict',message:'Check assignment, current revision, payment and clinical requirements.',retryable:false}}
          }
        }
        if (entity==='audit_log') {
          payload.actorId=actorId
          payload.entity=payload.recordType || payload.entity || 'activity'
          payload.metadata={patientId:payload.patientId,recordType:payload.recordType,kind:payload.kind,at:payload.at}
        }
        if(entity==='payments' && payload.receiptNo){
          const number=String(payload.receiptNo).trim().toUpperCase()
          await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[tenantId+':receipt:'+number])
          const duplicate=await client.query("select 1 from public.payments where hospital_id=$1 and upper(trim(attributes->>'receiptNo'))=$2 and id<>$3",[tenantId,number,recordId])
          if(!number || duplicate.rowCount) return {rejected:{code:'receipt_conflict',message:'Receipt number already used or invalid.',retryable:false}}
        }
        if(entity==='appointments'){
          const reject=()=>({rejected:{code:'appointment_conflict',message:'Check booking, assignment or availability.',retryable:false}})
          if(action==='delete'||!can('queue.manage'))return reject()
          await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[tenantId+':appointments'])
          const old=await getDomainRecord(tenantId,entity,recordId,client)
          if((action==='create')===!!old)return reject()
          const patient=await getDomainRecord(tenantId,'patients',payload.patientId,client)
          const clinician=await client.query("select 1 from public.staff s join public.staff_roles r on r.staff_id=s.id and r.hospital_id=s.hospital_id where s.hospital_id=$1 and s.id=$2 and r.role='doctor' and s.active and not s.is_deleted and (s.branch_id is null or s.branch_id=$3)",[tenantId,payload.clinicianId,payload.branchId])
          if(!patient||patient.deleted||(patient.branchId&&patient.branchId!==payload.branchId)||!clinician.rowCount)return reject()
          const clinic=hospitalConfig(settingsResult.rows[0]?.value||{}).departments.find(d=>d.id===payload.departmentId)
          if(!clinic||clinic.doctorIds?.length&&!clinic.doctorIds.includes(payload.clinicianId))return reject()
          if(payload.status==='arrived'){
            const visit=await getDomainRecord(tenantId,'visits',payload.visitId,client)
            if(!visit || visit.patientId!==payload.patientId || visit.appointmentId!==recordId)return reject()
          }
          const slots=await client.query("select attributes,id,scheduled_at as \"scheduledAt\",patient_id as \"patientId\",clinician_id as \"clinicianId\",status from public.appointments where hospital_id=$1 and not is_deleted and status in ('scheduled','arrived')",[tenantId])
          try{checkBooking(old,payload,clinic.booking||{},slots.rows.map(r=>({...r.attributes,...r})))}catch{return reject()}
        }
        if (['patients','visits'].includes(entity)) {
          const deny=()=>({rejected:{code:'forbidden',message:'Record unavailable or assignment changed',retryable:false}})
          await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[`${tenantId}:${entity}:${recordId}`])
          const original=await getDomainRecord(tenantId,entity,recordId,client)
          if (action==='create' ? !!original : !original || original.deleted) return deny()
          if(original?.branchId && !admin && original.branchId!==actor.branchId) return deny()
          if(entity==='patients'){
            if(original?.importSource!==payload.importSource || !isDeepStrictEqual(original?.legacy,payload.legacy)){
              if(!can('settings.manage') || (original && original.importSource!==payload.importSource)) return deny()
              if(payload.legacy!==undefined && !Array.isArray(payload.legacy)) return deny()
              const ids=[...(payload.legacy||[]).map(row=>row?.sourceId)]
              if(payload.importSource!==undefined) ids.push(payload.importSource)
              if(ids.length>100 || new Set(ids).size!==ids.length || ids.some(id=>typeof id!=='string' || !/^[a-zA-Z0-9_-]{1,60}$/.test(id))) return deny()
              await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[tenantId+':legacy-import'])
              const clash=await client.query(`select 1 from public.patients where hospital_id=$1 and id<>$2
                and (attributes->>'importSource'=any($3::text[]) or exists (
                  select 1 from jsonb_array_elements(attributes->'legacy') as link
                  where link->>'sourceId'=any($3::text[]))) limit 1`,[tenantId,recordId,ids])
              if(clash.rowCount) return deny()
            }
            if(action==='create') payload.revision=0
            else if(patientConflict(original,payload)) return {rejected:{code:'patient_conflict',message:'Review conflicting patient edits.',current:original,retryable:false}}
          }
          if(entity==='visits') {
            if(doctor){
              const prior=original?.clinical||{}, next=payload.clinical||{}
              const changes=key=>!isDeepStrictEqual(prior[key],next[key])
              const leaving=['closed','pending_discharge','discharged'].includes(payload.status) || payload.admission?.dischargedAt
              if((leaving || (changes('consultation') && ['discharge','discharged'].includes(next.consultation?.fields?.destination))) && !allowed('discharge'))return restricted()
              if(changes('orders')&&!allowed('order'))return restricted()
              if(['consultation','rounds','addenda'].some(changes)&&!allowed('sign'))return restricted()
              if(!['house_officer','registrar','consultant'].includes(policy?.levels?.[actorId])){
                if(action!=='update'||!original||!(changes('draft')||changes('roundDraft')))return restricted()
                if(payload.patientId!==original.patientId || !isDeepStrictEqual(original.route,payload.route) ||
                   !isDeepStrictEqual(original.vitals,payload.vitals) || !isDeepStrictEqual(original.admission,payload.admission) ||
                   !isDeepStrictEqual(original.charges||[],payload.charges||[]))return restricted()
                if(payload.status!==original.status&&!(original.status==='waiting'&&payload.status==='with_doctor'))return restricted()
                payload={...original,status:payload.status,clinical:next,updatedAt:timestamp()}
              }
            }
            if(!isDeepStrictEqual(original?.waiver,payload.waiver) || (original?.waiver && action==='delete'))return deny()
            if(action!=='delete' && !isDeepStrictEqual(original?.clinical,payload.clinical) && !clinicalWriteAllowed(original,payload,actor)) return deny()
            if(action!=='delete' && !isDeepStrictEqual(original?.vitals,payload.vitals) && !roles.some(r=>['doctor','nurse'].includes(r))) return deny()
            if(action!=='delete' && (!payload.patientId || (original && original.patientId!==payload.patientId))) return deny()
            if(action==='create') {
              if(!payload.route?.department?.trim() || (!admin && !can('queue.manage') && !payload.labOnly && !payload.pharmacyOnly)) return deny()
              const patient=await getDomainRecord(tenantId,'patients',payload.patientId,client)
              if(!patient || patient.deleted) return deny()
              payload.openedBy=actorId
            }
          }
        }
        if (entity==='visits' && payload.vitals && action!=='delete') {
          const current=await getDomainRecord(tenantId,'visits',recordId,client)
          if (JSON.stringify(stableValue(current?.vitals)) !== JSON.stringify(stableValue(payload.vitals))) {
            const patient=await getDomainRecord(tenantId,'patients',payload.patientId,client)
            try { payload.vitals.flags=requireVitals(payload.vitals,ageYears(patient || {})) }
            catch { return {rejected:{code:'vitals',message:'Check readings and confirmation.',retryable:false}} }
          }
        }
        if (action === 'create' && (['prescriptions','dispensings'].includes(entity) || (entity==='sales' && payload.patientId))) {
          const reject = message => ({rejected:{code:'medication_safety',message,retryable:false}})
          if (entity==='dispensings') {
            await client.query('select pg_advisory_xact_lock(hashtextextended($1,0))',[tenantId+':dispense:'+payload.prescriptionId])
            const rx = await getDomainRecord(tenantId,'prescriptions',payload.prescriptionId,client)
            if (!rx || rx.patientId !== payload.patientId) return reject('Patient and prescription must match.')
            const prior=await client.query("select attributes from public.dispensings where hospital_id=$1 and prescription_id=$2 and attributes->>'lineId'=$3",[tenantId,rx.id,payload.lineId])
            const line=rx.lines?.find(item=>item.id===payload.lineId)
            if(!payload.lineId || !canDispense(line,prior.rows.reduce((sum,row)=>sum+Number(row.attributes.qty),0),payload.qty)) return reject('Review remaining prescription quantity.')
          }
          const patient = await client.query('select attributes from public.patients where hospital_id=$1 and id=$2 and not is_deleted for share',[tenantId,payload.patientId])
          if (!patient.rowCount) return reject('Patient unavailable.')
          const lines = entity==='sales' ? payload.items : entity==='prescriptions' ? payload.lines : [payload]
          if (!Array.isArray(lines) || !lines.length) return reject('Medicine required.')
          const drugs = []
          for (const line of lines) {
            if (line.drugName || line.name) drugs.push(line)
            if (line.productId) {
              const product = await getDomainRecord(tenantId,'products',line.productId,client)
              if (!product) return reject('Product unavailable.')
              drugs.push(product)
            } else if (!line.drugName) return reject('Medicine name required.')
          }
          try {
            const reason = entity==='dispensings' && payload.approvals?.flagOverride?.reason
            const flags = enforceAllergies(patient.rows[0].attributes,drugs,{roles,actorId,reason:reason || ''})
            delete payload.allergyOverride
            if (flags.some(a=>a.severity==='major')) payload.allergyOverride={actorId,reason,at:timestamp()}
          } catch { return reject('Medication blocked. Review patient allergies.') }
        }
        if (entity === 'payments' && Array.isArray(payload.priorPaymentIds)) {
          await client.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`payment-visit:${tenantId}:${payload.visitId}`])
          const ledger = await client.query(
            'select id, attributes from public.payments where hospital_id = $1 and visit_id = $2 and not is_deleted',
            [tenantId, payload.visitId],
          )
          const previous = ledger.rows.find((entry) => entry.id === recordId)
          const ids = ledger.rows.filter((entry) => entry.attributes?.type !== 'pending').map((entry) => entry.id).sort()
          const references = (payload.methods || []).map((method) => method.reference?.trim().toLowerCase()).filter(Boolean)
          const duplicateReference = ledger.rows.some((entry) => entry.id !== recordId &&
            (entry.attributes?.methods || []).some((method) => references.includes(method.reference?.trim().toLowerCase())))
          const duplicatePending = payload.type === 'pending' && ledger.rows.some((entry) => entry.id !== recordId && entry.attributes?.type === 'pending')
          if (duplicateReference || duplicatePending || (action === 'update' && previous?.attributes?.type !== 'pending') ||
              JSON.stringify(ids) !== JSON.stringify(payload.priorPaymentIds)) {
            return { rejected: { code: 'payment_conflict', message: 'The visit payment ledger changed on another workstation. Reconcile this entry before collecting again.', retryable: false } }
          }
        }
        if (entity === 'sales' && action === 'create') {
          const productIds = [...new Set((Array.isArray(payload.items) ? payload.items : []).map((line) => String(line?.productId || '')))]
          const products = await client.query(
            'select id, attributes from public.products where hospital_id = $1 and id = any($2::text[]) and not is_deleted for share',
            [tenantId, productIds],
          )
          if (!productIds.length || products.rowCount !== productIds.length) {
            return { rejected: { code: 'validation_error', message: 'A sale item is missing from the hospital inventory', retryable: false } }
          }
          if (products.rows.some(({ attributes }) => attributes?.rx || attributes?.controlled)) {
            return { rejected: { code: 'validation_error', message: 'Prescription-only and controlled medicines must be handled through Dispensing', retryable: false } }
          }
        }
        if (doctorPrescription) {
          const result = await client.query(
            'select patient_id, branch_id, status, attributes from public.visits where hospital_id=$1 and id=$2 and not is_deleted',
            [tenantId, payload.visitId],
          )
          const visit = result.rows[0]
          const route = visit?.attributes?.route
          const assigned = route?.doctorId ? [actorId,actor.staffId].includes(route.doctorId) :
            route?.doctor ? route.doctor === actor.name : visit?.status === 'with_doctor'
          if (!visit || visit.status === 'closed' || !assigned || visit.patient_id !== payload.patientId ||
              (actor.branchId && visit.branch_id && actor.branchId !== visit.branch_id) ||
              payload.createdBy !== actorId || payload.status !== 'pending') {
            return { rejected: { code: 'forbidden', message: 'Prescriptions must be for an active consultation assigned to you', retryable: false } }
          }
          payload.prescriber = actor.name
        }
        if (entity === 'visits' && action !== 'delete') {
          const current = await client.query(
            'select attributes from public.visits where hospital_id = $1 and id = $2 for update',
            [tenantId, recordId],
          )
          const previous = current.rows[0]?.attributes || {}
          const changed = key => JSON.stringify(stableValue(previous[key] ?? null)) !== JSON.stringify(stableValue(payload[key] ?? null))
          if ((changed('clinical') && (!roles.some(role => ['doctor','nurse'].includes(role)) || denies.includes('clinical.workspace'))) ||
              (changed('admission') && !can('queue.manage') && !can('admissions.record') && !roles.includes('doctor'))) {
            return {rejected:{code:'forbidden',message:'Clinical or admission access required',retryable:false}}
          }
          const route = payload.route
          const oldRoute = current.rows[0]?.attributes?.route
          if (route?.doctorId && (route.doctorId !== oldRoute?.doctorId ||
              route.departmentId !== oldRoute?.departmentId || route.unitId !== oldRoute?.unitId)) {
            const settings = await client.query('select value from public.hospital_settings where hospital_id=$1', [tenantId])
            const department = settings.rows[0]?.value?.departments?.find((item) => item.id === route.departmentId)
            const unit = department?.units?.find((item) => item.id === route.unitId)
            if ([department, unit].some((destination) => destination?.doctorIds && !destination.doctorIds.includes(route.doctorId))) {
              return { rejected: { code: 'validation_error', message: 'Doctor is not assigned to this department or unit', retryable: false } }
            }
          }
          const handoff = current.rows[0]?.attributes?.emergencyHandoff
          const next = payload.emergencyHandoff
          if (next?.acknowledgedAt && !handoff?.acknowledgedAt) {
            const clinician = roles.some((role) => ['doctor', 'nurse'].includes(role))
            if (!handoff || !clinician || next.acknowledgedBy !== actorId ||
                !hasPermission({ permission: 'queue.manage', roles, grants, denies })) {
              return { rejected: { code: 'forbidden', message: 'Only clinical staff can acknowledge an existing emergency handoff', retryable: false } }
            }
            payload.emergencyHandoff = { ...handoff, acknowledgedAt: timestamp(), acknowledgedBy: actorId }
          } else if (handoff) {
            payload.emergencyHandoff = handoff
          } else if (next && (action !== 'create' || !payload.route?.emergency || !next.requestedAt)) {
            return { rejected: { code: 'invalid', message: 'An emergency handoff must be opened with an emergency visit', retryable: false } }
          }
        }
        const staffId = entity === 'staff' ? recordId : entity === 'staff_roles' ? String(payload.staffId || '') : null
        if (!admin && (entity === 'staff' || entity === 'staff_roles')) {
          const manager = await client.query(
            "select 1 from public.staff_roles where hospital_id=$1 and (staff_id=$2 or id=$3) and role='general_manager' limit 1",
            [tenantId, staffId || null, entity === 'staff_roles' ? recordId : null],
          )
          if (manager.rowCount) {
            return { rejected: { code: 'forbidden', message: 'Only hospital administrators can change a manager account' } }
          }
        }
        let deletedStaffAuthUserId = null
        if (entity === 'staff' && action === 'delete') {
          const existing = await client.query('select auth_user_id from public.staff where hospital_id=$1 and id=$2', [tenantId, recordId])
          deletedStaffAuthUserId = existing.rows[0]?.auth_user_id || null
        }
        if (staffId && entity === 'staff_roles' && !await getStaff(tenantId, staffId)) {
          return { rejected: { code: 'not_found', message: 'Staff account does not exist in this hospital', retryable: false } }
        }
        if (entity === 'staff' && action !== 'delete') await saveDomainRecord(client, tenantId, entity, recordId, payload, false)
        else await saveDomainRecord(client, tenantId, entity, recordId, payload, action === 'delete')

        if (deletedStaffAuthUserId) {
          await client.query(`update public.profiles set active=false,roles='{}',perm_grants='{}',perm_denies='{}',updated_at=now() where id=$1 and hospital_id=$2`, [deletedStaffAuthUserId, tenantId])
          await client.query('delete from public.profile_roles where user_id=$1 and hospital_id=$2', [deletedStaffAuthUserId, tenantId])
          await client.query("update public.devices set status='revoked',updated_at=now() where hospital_id=$1 and assigned_staff_id=$2 and not is_deleted", [tenantId, recordId])
        }

        if (entity === 'staff_roles') {
          const staff = await client.query('select auth_user_id from public.staff where hospital_id = $1 and id = $2', [tenantId, staffId])
          if (staff.rows[0]?.auth_user_id) {
            const rolesResult = await client.query('select role from public.staff_roles where hospital_id = $1 and staff_id = $2', [tenantId, staffId])
            const assigned = rolesResult.rows.map((row) => row.role)
            await client.query('update public.profiles set roles = $3, updated_at = now() where id = $1 and hospital_id = $2', [staff.rows[0].auth_user_id, tenantId, assigned])
            await client.query('delete from public.profile_roles where user_id=$1 and hospital_id=$2', [staff.rows[0].auth_user_id, tenantId])
            for (const role of assigned) await client.query('insert into public.profile_roles (id,user_id,hospital_id,role) values ($1,$2,$3,$4) on conflict (user_id,hospital_id,role) do nothing', [`${staff.rows[0].auth_user_id}:${tenantId}:${role}`,staff.rows[0].auth_user_id,tenantId,role])
          }
        }
        if (['appointments','diagnostic_services','diagnostic_orders','surgeries','patients','visits','prescriptions','dispensings','payments','hmo_claims'].includes(entity)) {
          await client.query('insert into public.audit_logs(id,hospital_id,actor_id,action,entity,record_id,metadata) values(gen_random_uuid()::text,$1,$2,$3,$4,$5,$6::jsonb)',
            [tenantId,actorId,entity+'.'+action,entity,recordId,JSON.stringify({patientId:entity==='patients'?recordId:payload.patientId})])
        }
        const changePayload = action === 'delete' ? null : payload
        await appendSyncChange(client, tenantId, entity, recordId, action, changePayload, actorId)
        const ack = { acked: true }
        await client.query('insert into public.sync_operations (op_id,hospital_id,actor_id,result) values ($1,$2,$3,$4::jsonb)', [opId, tenantId, actorId, JSON.stringify(ack)])
        return ack
      })
      if (result.acked) acked.push(opId)
      else rejected.push({ opId, ...result.rejected })
    } catch (error) {
      if(error.code==='SCOPE' || error.code==='23505') rejected.push({opId,code:'conflict',message:'Record unavailable or already saved',retryable:false})
      else if (error.code === '23503') rejected.push({ opId, code: 'not_found', message: 'A linked record is missing from this hospital', retryable: false })
      else throw error
    }
  }
  return { acked, rejected }
}

export async function readSupabaseChanges({ tenantId, cursor = 0, auth }) {
  const result = await query('select sequence,entity,record_id,operation,payload,created_at from public.sync_changes where hospital_id = $1 and sequence > $2 order by sequence asc limit 500', [tenantId, Number(cursor || 0)])
  const changes = result.rows.filter((row) => canReadRecord(row.entity, auth, row.payload)).map((row) => ({ cursor: Number(row.sequence), entity: row.entity, recordId: row.record_id, op: row.operation, payload: row.payload, at: row.created_at }))
  return { changes, cursor: result.rows.length ? Number(result.rows.at(-1).sequence) : Number(cursor || 0) }
}

export async function readSupabaseSnapshot({ tenantId, pageState = null, pageSize = 200, auth }) {
  let highWater = pageState?.highWater
  let afterEntity = ''
  let afterId = ''
  if (pageState?.after) {
    const parts = String(pageState.after).split('|')
    afterEntity = parts[0] || ''
    afterId = parts.slice(1).join('|')
    if (!afterEntity || !afterId) throw new Error('Invalid snapshot cursor')
  }
  if (highWater == null) {
    const latest = await query('select coalesce(max(sequence),0)::bigint as sequence from public.sync_changes where hospital_id = $1', [tenantId])
    highWater = Number(latest.rows[0].sequence)
  }
  const page = []
  let hasMore = false
  for (const entity of [...tenantEntities].sort()) {
    if ((afterEntity && entity < afterEntity) || !canReadSyncEntity(entity, auth)) continue
    const cursor = entity === afterEntity ? afterId : ''
    const rows = await listDomainRecordsAfter(tenantId, entity, cursor, pageSize - page.length + 1)
    for (const payload of rows) {
      if (page.length === pageSize) { hasMore = true; break }
      page.push({ entity, recordId: payload.id, payload })
    }
    if (hasMore) break
  }
  const last = page.at(-1)
  const nextState = hasMore && last ? { after: `${last.entity}|${last.recordId}`, highWater } : null
  return { records: page.filter(item => canReadRecord(item.entity, auth, item.payload)), nextState, deltaCursor: highWater }
}
