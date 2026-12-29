import {StoredScans} from './FacilityScans'
import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useRecordView } from '@/hooks/useRecordView'
import { useHospital } from '@/hooks/useHospital'
import { pastSurgeries } from '@/lib/surgery'
import { Modal, Button, Input, Pill, useToast } from '@/components'
import { ageFrom } from '@/lib/patients'
import { patientAuditEntries } from '@/lib/audit'
import { formatDateTime } from '@/lib/format'
import { roleLabel } from '@/auth/roles'

const listText = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : v || '')
const FIELDS = [
  { key: 'allergies', label: 'Known allergies', show: (p) => listText(p.allergies) },
  { key: 'bloodGroup', label: 'Blood group', choice: ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] },
  { key: 'genotype', label: 'Genotype', choice: ['AA', 'AS', 'AC', 'SS', 'SC', 'CC'] },
  { key: 'dob', label: 'Date of birth', type: 'date', show: (p) => (p.dob ? `${p.dob}${ageFrom(p.dob) != null ? ` (${ageFrom(p.dob)} yrs)` : ''}` : '') },
  { key: 'age', label: 'Age (years)', type: 'number', fromDob: true, show: (p) => (p.age != null && p.age !== '' ? String(p.age) : (ageFrom(p.dob) != null ? String(ageFrom(p.dob)) : '')) },
  { key: 'sex', label: 'Sex', choice: ['male', 'female'], choiceLabel: (c) => (c === 'male' ? 'Male' : 'Female'), show: (p) => (p.sex ? (p.sex === 'male' ? 'Male' : 'Female') : '') },
  { key: 'phone', label: 'Phone number', type: 'tel' },
  { key: 'address', label: 'Address' },
  { key: 'stateOfOrigin', label: 'State of origin' },
  { key: 'tribe', label: 'Tribe', sensitive: true },
  { key: 'occupation', label: 'Occupation' },
  { key: 'religion', label: 'Religion', sensitive: true },
  { key: 'maritalStatus', label: 'Marital status' },
  { key: 'kinName', label: 'Next of kin' },
  { key: 'kinPhone', label: 'Next of kin phone', type: 'tel' },
]

export default function PatientRecord({ patient, onClose }) {
  const { user, can } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const [editing, setEditing] = useState(null)
  const [value, setValue] = useState('')
  const [tab, setTab] = useState('details')
  const [kind, setKind] = useState('all')
  const { data: conflict } = useLiveQuery(()=>repo.patientConflict(patient.id),[repo,patient.id])
  const [reason,setReason] = useState('')
  async function resolve(local) {
    try {
      await repo.resolveConflict(conflict,local,reason,user.id)
      toast.success('Reviewed version queued')
      onClose()
    } catch(error) { toast.error(error.message) }
  }
  const canAudit = can(PERM.AUDIT_VIEW)
  const { config } = useHospital()
  const { data: surgeries } = useLiveQuery(() => repo.list('surgeries').catch(() => []), [repo])
  const operations = pastSurgeries(surgeries || [], patient.id)
  const allergyText = listText(patient.allergies)
  const noAllergy = /^(none|nil|nkda|no known( drug)? allergies?)$/i.test(allergyText.trim())
  const fields = FIELDS.filter((f) => !f.sensitive || config.sensitiveDemographics)
  useRecordView({ recordType: 'patient', recordId: patient.id, patientId: patient.id, patientName: patient.fullName, label: 'patient record' })
  const { data: audit } = useLiveQuery(() => (canAudit && tab === 'access' ? repo.list('audit_log') : []), [repo, canAudit, tab])
  const { data: staff } = useLiveQuery(() => (canAudit && tab === 'access' ? repo.list('staff') : []), [repo, canAudit, tab])
  const names = new Map((staff || []).map((s) => [s.id, s.name]))
  const access = patientAuditEntries(audit || [], patient, kind)

  useEffect(() => {
    if (!editing) return
    document.getElementById(`pr-${editing}`)?.focus()
  }, [editing])

  async function save(field) {
    if (field.type === 'number' && value !== '' && (!Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 130)) {
      toast.error('Enter an age between 0 and 130, or leave it blank.')
      return
    }
    const nextValue = field.type === 'number' ? (value === '' ? null : Number(value)) : String(value).trim()
    const before = { [field.key]: patient[field.key] ?? '' }
    if (field.key==='allergies' && patient.allergyList?.length) {
      toast.error('Structured allergies must be reviewed in clerking.')
      return
    }
    await repo.update('patients', patient.id, { [field.key]: nextValue, ...(field.key==='allergies' ? {noKnownAllergies:false} : {}) })
    await repo.create('audit_log', { action: 'patient.updated', ref: patient.fullName, patientId: patient.id, kind: 'change', actorId: user.userId, at: new Date().toISOString(), before, after: { [field.key]: nextValue } })
    toast.success('Saved')
    setEditing(null)
  }

  return (
    <Modal title={patient.fullName} onClose={onClose} labelledBy="record-title" actions={<Button variant="primary" onClick={onClose}>Close</Button>}>
      {import.meta.env.VITE_LEGACY_SCANS === "true" && can(PERM.PATIENTS_MANAGE) && can(PERM.SETTINGS_MANAGE) && <StoredScans key={patient.id} patient={patient}/>}
      {(patient.importSource || patient.legacy?.length>0) && <Pill>Imported record</Pill>}
      {conflict && can(PERM.PATIENTS_MANAGE) && <section role="alert">
        <h3>Review conflicting edits</h3>
        <p>Both drafts stay on this device. Allergy entries from both versions will be retained. Review them in clerking.</p>
        <table><thead><tr><th>Field</th><th>Server</th><th>This device</th></tr></thead>
        <tbody>{[...new Set([...Object.keys(conflict.server),...Object.keys(conflict.draft)])].filter(k=>JSON.stringify(conflict.server[k])!==JSON.stringify(conflict.draft[k])).map(k=>
          <tr key={k}><th>{k}</th><td>{JSON.stringify(conflict.server[k])}</td><td>{JSON.stringify(conflict.draft[k])}</td></tr>)}</tbody></table>
        <Input label="Reason for decision" value={reason} onChange={e=>setReason(e.target.value)}/>
        <Button disabled={!reason.trim()} onClick={()=>resolve(false)}>Keep server fields</Button>
        <Button disabled={!reason.trim()} onClick={()=>resolve(true)}>Keep device fields</Button>
      </section>}
      {canAudit && <div className="filter-chips mb-2" role="tablist" aria-label="Record sections">
        <button type="button" role="tab" aria-selected={tab === 'details'} className={`filter-chip ${tab === 'details' ? 'active' : ''}`} onClick={() => setTab('details')}>Details</button>
        <button type="button" role="tab" aria-selected={tab === 'access'} className={`filter-chip ${tab === 'access' ? 'active' : ''}`} onClick={() => setTab('access')}>Access history</button>
      </div>}
      {tab === 'access' ? <div>
        <p className="text-muted" style={{ marginTop: 0 }}>Everyone who opened or changed this patient&apos;s records, newest first.</p>
        <div className="seg mb-2" style={{ gridTemplateColumns: 'repeat(3, 1fr)', maxWidth: 320 }} role="radiogroup" aria-label="Show">
          {[['all', 'All'], ['view', 'Viewed'], ['change', 'Changed']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{l}</button>)}
        </div>
        {!access.length && <div className="empty-row">Nothing recorded yet.</div>}
        {access.slice(0, 200).map((a) => <div key={a.id} className="row-line">
          <span className="grow">
            <span className="r-title">{a.actorName || names.get(a.actorId) || 'Unknown staff'}{a.actorRoles?.length ? <span className="text-muted"> · {a.actorRoles.map(roleLabel).join(', ')}</span> : null}</span>
            <span className="r-sub">{a.kind === 'view' ? `Opened ${String(a.ref || '').split(' · ').slice(1).join(' · ') || a.recordType}` : `${a.action.replace(/[._]/g, ' ')}${a.ref ? ` · ${a.ref}` : ''}`}</span>
          </span>
          <span className="text-muted" style={{ fontSize: 13, whiteSpace: 'nowrap' }}>{formatDateTime(a.at)}</span>
          <Pill tone={a.kind === 'view' ? 'info' : 'pending'} dot={false}>{a.kind === 'view' ? 'Viewed' : 'Changed'}</Pill>
        </div>)}
      </div> : <>
      <div className={`record-allergy ${!allergyText ? 'unknown' : noAllergy ? 'none' : 'has'}`} role={allergyText && !noAllergy ? 'alert' : undefined}>
        <strong>{!allergyText ? 'Allergies not recorded' : noAllergy ? 'No known allergies' : `▲ Allergies: ${allergyText}`}</strong>
        {!allergyText && <span> · ask the patient and add them below</span>}
      </div>
      <div className="text-muted mb-2">Patient ID {patient.dibiaId}. Tap Add on a flagged line to fill it in.</div>
      {fields.map((f) => {
        if (f.fromDob && patient.dob) return (
          <div key={f.key} className="row-line">
            <span className="grow"><span className="r-sub" style={{ fontWeight: 600 }}>{f.label}</span>
              <span className="r-title" style={{ fontWeight: 500 }}>{ageFrom(patient.dob) ?? '-'} <span className="text-muted">· worked out from the date of birth</span></span></span>
          </div>
        )
        const shown = f.show ? f.show(patient) : patient[f.key]
        const empty = !shown
        return (
          <div key={f.key} className="row-line">
            {empty && <span className="flag" aria-label="Missing" />}
            <span className="grow">
              <span className="r-sub" style={{ fontWeight: 600 }}>{f.label}</span>
              {editing === f.key ? (
                f.choice ? (
                  <span className="row" style={{ gap: 8 }}>
                    {f.choice.map((c) => <Button key={c} size="sm" variant={value === c ? 'primary' : 'ghost'} onClick={() => setValue(c)}>{f.choiceLabel ? f.choiceLabel(c) : c}</Button>)}
                  </span>
                ) : (
                  <Input id={`pr-${f.key}`} type={f.type || 'text'} min={f.type === 'number' ? 0 : undefined} max={f.type === 'number' ? 130 : undefined} step={f.type === 'number' ? 1 : undefined} value={value} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && save(f)} />
                )
              ) : (
                <span className="r-title" style={{ fontWeight: 500 }}>{empty ? 'Not recorded' : shown}</span>
              )}
            </span>
            {editing === f.key ? (
              <>
                <Button size="sm" variant="primary" onClick={() => save(f)}>Save</Button>
                <Button size="sm" variant="quiet" onClick={() => setEditing(null)}>Cancel</Button>
              </>
            ) : (
              <Button size="sm" variant={empty ? 'ghost' : 'quiet'} onClick={() => { setEditing(f.key); setValue(f.key === 'allergies' ? allergyText : patient[f.key] || '') }}>{empty ? 'Add' : 'Edit'}</Button>
            )}
          </div>
        )
      })}
      <h4 className="record-subhead">Past operations here</h4>
      {!operations.length && <div className="empty-row">None recorded at this hospital.</div>}
      {operations.map((o) => <div key={o.id} className="row-line">
        <span className="grow"><span className="r-title">{o.procedure}</span>
          <span className="r-sub">{o.date}{o.surgeon ? ` · ${o.surgeon}` : ''}{o.complications ? ` · Complications: ${o.complications}` : ''}</span></span>
      </div>)}
      </>}
    </Modal>
  )
}
