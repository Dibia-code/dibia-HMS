import FacilityName from '@/components/FacilityName'
import StaffName from '@/components/StaffName'
import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { Button, Field, FormGrid, Input, Modal, Select, useToast } from '@/components'
import { routingDepartments, walkInService } from '@/lib/hospital'

// Short registration for someone who only wants a test or drugs: no
// consultation, no next of kin. They go straight to the lab or pharmacy list.
export default function WalkInModal({ config, onClose, onDone }) {
  const { user } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const [f, setF] = useState({ firstName: '', surname: '', sex: '', dob: '', age: '', phone: '', to: 'lab', refDoctor: '', refFacility: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setF((x) => ({ ...x, [key]: e.target.value }))
  const departments = routingDepartments(config)
  const target = departments.find((d) => walkInService(d, config) === f.to)

  async function save() {
    if (!f.firstName.trim() || !f.surname.trim()) return setError('Enter the first name and surname.')
    if (!f.sex) return setError('Select the sex. Lab reference ranges depend on it.')
    if (!f.dob && !f.age) return setError('Enter a date of birth or an age in years.')
    if (!f.phone.trim()) return setError('Enter a phone number so the patient can be reached with results.')
    if (!target) return setError('Walk-ins to the lab and pharmacy are turned off in Settings → Hospital.')
    setBusy(true)
    setError('')
    try {
      const referrer = { clinician: f.refDoctor.trim(), facility: f.refFacility.trim(), phone: '' }
      const lab = f.to === 'lab'
      const { patient } = await repo.registerPatient({
        patient: {
          firstName: f.firstName.trim(), surname: f.surname.trim(), otherNames: '',
          fullName: `${f.firstName.trim()} ${f.surname.trim()}`, sex: f.sex, dob: f.dob,
          age: f.dob ? null : Number(f.age) || null, phone: f.phone.trim(), lightRecord: true, registeredAt: 'reception-walk-in',
        },
        visit: {
          route: { departmentId: target.id, department: lab ? 'Laboratory' : 'Pharmacy', doctor: '' },
          charges: [], status: lab ? 'at_cashier' : 'at_pharmacy', sentFromReception: true,
          ...(lab ? { labOnly: true, source: referrer.clinician || referrer.facility ? 'external' : 'walk-in', referrer } : { pharmacyOnly: true }),
        },
        actorId: user.userId,
      })
      toast.success(`${patient.fullName} sent to the ${lab ? 'lab' : 'pharmacy'}`)
      onDone(patient)
    } catch (err) {
      setError(err.message || 'Could not register the walk-in')
    } finally {
      setBusy(false)
    }
  }

  return <Modal title="Walk-in for lab or pharmacy" onClose={() => !busy && onClose()} actions={<>
    <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
    <Button variant="primary" onClick={save} disabled={busy}>Send to {f.to === 'lab' ? 'lab' : 'pharmacy'}</Button>
  </>}>
    <p className="text-muted" style={{ marginTop: 0 }}>For someone who only wants a test or drugs. No consultation fee and no doctor&apos;s queue. Search above first if they have been here before.</p>
    <div className="seg two mb-2" role="radiogroup" aria-label="Send to">
      {[['lab', 'Laboratory'], ['pharmacy', 'Pharmacy']].map(([key, label]) =>
        <button key={key} type="button" role="radio" aria-checked={f.to === key} onClick={() => setF((x) => ({ ...x, to: key }))}>{label}</button>)}
    </div>
    <FormGrid>
      <Field label="First name" htmlFor="wk-first" required><Input id="wk-first" value={f.firstName} onChange={set('firstName')} autoFocus /></Field>
      <Field label="Surname" htmlFor="wk-surname" required><Input id="wk-surname" value={f.surname} onChange={set('surname')} /></Field>
      <Field label="Sex" htmlFor="wk-sex" required>
        <Select id="wk-sex" value={f.sex} onChange={set('sex')}><option value="">Choose…</option><option value="female">Female</option><option value="male">Male</option></Select>
      </Field>
      <Field label="Phone" htmlFor="wk-phone" required><Input id="wk-phone" type="tel" value={f.phone} onChange={set('phone')} /></Field>
      <Field label="Date of birth" htmlFor="wk-dob"><Input id="wk-dob" type="date" value={f.dob} onChange={set('dob')} /></Field>
      <Field label="Or age (years)" htmlFor="wk-age"><Input id="wk-age" inputMode="numeric" value={f.age} disabled={Boolean(f.dob)} onChange={set('age')} /></Field>
      {f.to === 'lab' && <>
        <Field label="Referring doctor" htmlFor="wk-doc" hint="Blank if self-referred"><StaffName id="wk-doc" value={f.refDoctor} onChange={set('refDoctor')} /></Field>
        <Field label="Referring hospital or clinic" htmlFor="wk-fac"><FacilityName id="wk-fac" value={f.refFacility} onChange={set('refFacility')} /></Field>
      </>}
    </FormGrid>
    {error && <p role="alert" className="mt-2" style={{ color: 'var(--critical)' }}>{error}</p>}
  </Modal>
}
