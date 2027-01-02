import { TrainingDesk } from '../care/Arrival'
import ReceptionLink from '../care/ReceptionLink'
import {useIntakeDraft} from '@/components/shell/IntakeDrafts'
import {registrationContact, needsContact} from '@/lib/contact'
import ContactFields from '@/components/ContactFields'
import FacilityName from '@/components/FacilityName'
import StaffName from '@/components/StaffName'
import {checkBooking,reminder} from '../../../../backend/src/shared/appointment.js'
import LegacyImport from './LegacyImport'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { useHospital } from '@/hooks/useHospital'
import { useToast, usePageHeader, Button, Card, CardHead, Field, Input, Select, Pill, DataTable, Icon, Switch, Modal } from '@/components'
import { searchPatients, findPossibleDuplicates, ageFrom, dobMatches } from '@/lib/patients'
import { STATUS_BY_KEY, routingDepartments, walkInService } from '@/lib/hospital'
import { naira, relativeTime, formatDate } from '@/lib/format'
import PatientRecord from './PatientRecord'
import WalkInModal from './WalkInModal'
import { missingConsultationFees, activeDoctors, eligibleDoctors, consultationCharges, consultationRate, consultationRoute } from '@/lib/consultation'

const EMPTY = {
  firstName: '', surname: '', otherNames: '', dob: '', age: '', sex: '', phone: '', stateOfOrigin: '', tribe: '', occupation: '', religion: '', maritalStatus: '', address: '', kinName: '', kinPhone: '', photo: '', allergies: [], symptoms: [],
}
const STEPS = ['Identity', 'Contact', 'Confirm']

// Ask, don't show: the patient gives their date of birth and the app checks it.
function IdentityCheck({ patient, confirmed, onConfirm }) {
  const [dob, setDob] = useState('')
  const [misses, setMisses] = useState(0)
  const [noDob, setNoDob] = useState(false)
  if (!patient.dob || noDob) return <label className="row mb-2">
    <input type="checkbox" checked={confirmed} onChange={(event) => onConfirm(event.target.checked)} />
    <span>I confirmed the patient’s full name and Dibia ID{noDob ? ' (patient could not give a date of birth)' : ''}.</span>
  </label>
  if (confirmed) return <p className="identity-ok mb-2">✓ Date of birth matches the record.</p>
  return <div className="identity-check mb-2">
    <Field label="Ask the patient: what is your date of birth?" htmlFor="id-dob" hint="Do not read it out to them. The record is checked, not shown."
      error={misses ? (misses >= 3 ? 'Still does not match. Check you have the right patient, or confirm with the Dibia ID or card.' : 'Does not match the record. Ask again.') : undefined}>
      <div className="row" style={{ gap: 8 }}>
        <Input id="id-dob" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
        <Button variant="ghost" disabled={!dob} onClick={() => { if (dobMatches(patient.dob, dob)) onConfirm(true); else setMisses((m) => m + 1) }}>Check</Button>
      </div>
    </Field>
    <Button size="sm" variant="quiet" onClick={() => setNoDob(true)}>Patient does not know it · confirm with Dibia ID instead</Button>
  </div>
}

function TokenInput({ id, value = [], onChange }) {
  const items = Array.isArray(value)
    ? value.filter((item) => typeof item === 'string' && item.trim())
    : typeof value === 'string' && value.trim()
      ? value.split(/[,;\n]+/).map((item) => item.trim()).filter(Boolean)
      : []
  const [draft, setDraft] = useState('')
  const add = () => {
    const next = draft.trim().replace(/,$/, '')
    if (next && !items.some((item) => item.toLowerCase() === next.toLowerCase())) onChange([...items, next])
    setDraft('')
  }
  return <div className="token-input" onClick={(e) => e.currentTarget.querySelector('input')?.focus()}>
    {items.map((item) => <span className="token" key={item}>{item}<button type="button" aria-label={`Remove ${item}`} onClick={() => onChange(items.filter((v) => v !== item))}>×</button></span>)}
    <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add() } if (e.key === 'Backspace' && !draft && items.length) onChange(items.slice(0, -1)) }} onBlur={add} placeholder="Add item…" />
  </div>
}

function downscale(file, max = 160) {
  return new Promise((resolve) => {
    const reader = new FileReader()
    reader.onload = () => {
      const img = new Image()
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height))
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(img.width * scale)
        canvas.height = Math.round(img.height * scale)
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
        resolve(canvas.toDataURL('image/jpeg', 0.7))
      }
      img.onerror = () => resolve('')
      img.src = reader.result
    }
    reader.onerror = () => resolve('')
    reader.readAsDataURL(file)
  })
}

function Steps({ step, onJump }) {
  return (
    <ol className="steps" aria-label="Registration steps">
      {STEPS.map((label, i) => (
        <li key={label} className={i + 1 === step ? 'current' : i + 1 < step ? 'done' : ''}>
          <button type="button" disabled={i + 1 > step} onClick={() => onJump(i + 1)}>
            <span className="n">{i + 1 < step ? <Icon name="check" size={14} /> : i + 1}</span>
            <span className="l">{label}</span>
          </button>
        </li>
      ))}
    </ol>
  )
}

function RoutingFields({ config = {}, route = {}, setRoute, hmo = {}, setHmo, doctors = [] }) {
  const departments = routingDepartments(config)
  const department = departments.find((item) => item.id === route.departmentId)
  const units = department?.units || []
  const availableDoctors = eligibleDoctors(doctors, department, route.unitId)
  const direct = walkInService(department, config)
  return (
    <div className="stack-gap">
      <div className="form-grid">
        <Field label="Send patient to" htmlFor="route">
          <Select id="route" value={route.departmentId || ''} onChange={(e) => setRoute({ ...route, departmentId: e.target.value, unitId: '', doctorId: '' })}>
            <option value="">Not assigned yet</option>
            {departments.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name} ({naira(d.fee)})
              </option>
            ))}
          </Select>
        </Field>
        {direct && <>
          {direct === 'lab' && <>
            <Field label="Referring doctor" htmlFor="route-ref-doc" hint="Blank if the patient came on their own">
              <StaffName id="route-ref-doc" value={route.refDoctor || ''} onChange={(e) => setRoute({ ...route, refDoctor: e.target.value })} />
            </Field>
            <Field label="Referring hospital or clinic" htmlFor="route-ref-fac">
              <FacilityName id="route-ref-fac" value={route.refFacility || ''} onChange={(e) => setRoute({ ...route, refFacility: e.target.value })} />
            </Field>
          </>}
          <p className="text-muted col-span-2" style={{ margin: 0 }}>{direct === 'lab'
            ? 'Walk-in for tests: no consultation fee. The patient goes straight to the lab’s “Sent from Reception” list; the lab fills the request slip and the tests are billed for the Cashier.'
            : 'Walk-in for drugs: no consultation fee. The patient goes straight to the pharmacy’s “Sent from Reception” list; the pharmacist logs the outside prescription or sells over the counter.'}</p>
        </>}
        {!direct && units.length > 0 && <Field label="Unit" htmlFor="route-unit">
          <Select id="route-unit" value={route.unitId || ''} onChange={(e) => setRoute({ ...route, unitId: e.target.value, doctorId: '' })}>
            <option value="">Department queue</option>
            {units.map((unit) => <option key={unit.id} value={unit.id}>{unit.name}</option>)}
          </Select>
        </Field>}
        {!direct && <Field label="Doctor" htmlFor="doctor">
          <Select id="doctor" disabled={!department} value={route.doctorId || ''} onChange={(e) => setRoute({ ...route, doctorId: e.target.value })}>
            <option value="">Assign later in queue</option>
            {availableDoctors.map((doctor) => <option key={doctor.id} value={doctor.id}>{doctor.name} ({naira(consultationRate(department, doctor.id))})</option>)}
          </Select>
        </Field>}
      </div>
      {department && !direct && <label><input type="checkbox" checked={route.pregnant===true} onChange={e=>setRoute({...route,pregnant:e.target.checked})}/> Confirmed pregnancy this visit</label>}
      {department && !direct && <p>Consultation fee {naira(consultationRate(department, route.doctorId))}</p>}
      <div className="toggle-row">
        <div>
          <div className="tname">Patient has HMO or insurance cover</div>
          <div className="tsub">The cashier will see the scheme and can bill it as a receivable.</div>
        </div>
        <Switch checked={!!hmo.on} onChange={(on) => setHmo({ ...hmo, on })} />
      </div>
      {hmo.on && (
        <div className="form-grid">
          <Field label="HMO scheme" htmlFor="scheme">
            <Input id="scheme" value={hmo.scheme} onChange={(e) => setHmo({ ...hmo, scheme: e.target.value })} placeholder="Scheme name" />
          </Field>
          <Field label="Member ID" htmlFor="memberId">
            <Input id="memberId" value={hmo.memberId} onChange={(e) => setHmo({ ...hmo, memberId: e.target.value })} />
          </Field>
        </div>
      )}
    </div>
  )
}

export default function ReceptionPage() {
  const { user } = useAuth()
  const repo = useRepo()
  const toast = useToast()
  const navigate = useNavigate()
  const { config } = useHospital()
  const [walkIn, setWalkIn] = useState(false)

  const { data: patients } = useLiveQuery(() => repo.list('patients'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: staffRoles } = useLiveQuery(() => repo.list('staff_roles'), [repo])
  const doctors = activeDoctors(staff, staffRoles)

  usePageHeader({ title: 'Register patient', subtitle: 'Find a returning patient or register a new one' }, [])

  const [query, setQuery] = useState('')
  const [selectedPatient, setSelectedPatient] = useState(null)
  const [when,setWhen]=useState('')
  const {data:bookings}=useLiveQuery(()=>repo.list('appointments'),[repo])
  const [identityConfirmed, setIdentityConfirmed] = useState(false)
  const [emergency, setEmergency] = useState(false)
  const existing = selectedPatient

  function setExisting(patient) {
    if(existing?.id!==patient?.id){
      setRoute({departmentId:'',unitId:'',doctorId:''})
      setHmo({on:false,scheme:'',memberId:''})
      setWhen('')
    }
    setSelectedPatient(patient)
    setIdentityConfirmed(false)
  }
  const [registering, setRegistering] = useState(false)
  const [step, setStep] = useState(1)
  const [form, setForm, draftPrompt, clearDraft, hasDraft] = useIntakeDraft('reception', EMPTY, startNew)
  const [errors, setErrors] = useState({})
  const [dupDismissed, setDupDismissed] = useState(false)
  const [currentRoute, setRoute] = useState({ departmentId: '', unitId: '', doctorId: '' })
  const route=currentRoute
  const [hmo, setHmo] = useState({ on: false, scheme: '', memberId: '' })
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)
  const [record, setRecord] = useState(null)
  const [focusId, setFocusId] = useState(null)
  const photoRef = useRef(null)

  const pendingContacts = (patients || []).filter(needsContact)
  const results = useMemo(() => searchPatients(patients || [], query), [patients, query])
  const candidates = useMemo(
    () => (registering ? findPossibleDuplicates(patients || [], form) : []),
    [patients, form.firstName, form.surname, form.phone, registering], // eslint-disable-line react-hooks/exhaustive-deps
  )
  const duplicates = step < 3 ? candidates : []

  useEffect(() => {
    if (!focusId) return
    const el = document.getElementById(focusId)
    if (el) el.focus()
    setFocusId(null)
  }, [focusId, step])

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }))
    setErrors((er) => ({ ...er, [k]: undefined, contact: undefined }))
  }

  const lastVisit = (patientId) =>
    (visits || []).filter((v) => v.patientId === patientId).sort((a, b) => new Date(b.openedAt) - new Date(a.openedAt))[0]

  const todays = useMemo(() => {
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    return (visits || [])
      .filter((v) => new Date(v.openedAt) >= start)
      .sort((a, b) => new Date(b.openedAt) - new Date(a.openedAt))
      .slice(0, 8)
  }, [visits])

  function reset() {
    setQuery('')
    setExisting(null)
    setRegistering(false)
    setStep(1)
    setForm(EMPTY)
    setErrors({})
    setDupDismissed(false)
    setRoute({ departmentId: '', unitId: '', doctorId: '' })
    setHmo({ on: false, scheme: '', memberId: '' })
    setDone(null)
    setEmergency(false)
  }

  function startNew() {
    setRoute({departmentId:'',unitId:'',doctorId:''})
    setHmo({on:false,scheme:'',memberId:''})
    setExisting(null)
    setRegistering(true)
    setStep(1)
    setDone(null)
    setFocusId('firstName')
  }

  function registrationErrors(section) {
    const errors = {}
    if (section === 1) {
      if (!form.firstName.trim() || !form.surname.trim()) errors.firstName = 'Enter first name and surname.'
      if (!form.dob && form.age === '') errors.age = 'Enter a date of birth or an estimated age.'
      if (form.dob && form.dob > new Date().toISOString().slice(0, 10)) errors.dob = 'Enter a date of birth in the past or today.'
      if (form.age !== '' && (!Number.isInteger(Number(form.age)) || Number(form.age) < 0 || Number(form.age) > 130)) {
        errors.age = 'Enter a whole age between 0 and 130.'
      }
      if (!form.sex) errors.sex = 'Select the recorded sex.'
    } else {
      try { registrationContact(form) } catch (err) { errors.contact = err.message }
      if (!form.address.trim() && form.contactOwner !== 'Unavailable') errors.address = 'Enter the patient’s address.'
    }
    return errors
  }

  function next() {
    const errors = registrationErrors(step)
    setErrors(errors)
    if (Object.keys(errors).length) return
    setStep((s) => s + 1)
    setFocusId(step === 1 ? 'phone' : null)
  }

  function jump(toStep, field) {
    setStep(toStep)
    if (field) setFocusId(field)
  }

  async function onPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const photo = await downscale(file)
    setForm((f) => ({ ...f, photo }))
  }

  const allergyItems = Array.isArray(form.allergies)
    ? form.allergies
    : typeof form.allergies === 'string' && form.allergies.trim()
      ? form.allergies.split(/[,;\n]+/).map((item) => item.trim()).filter(Boolean)
      : []
  async function openEmergency() {
    if (busy) return
    const department = routingDepartments(config).find((item) => item.name.trim().toLowerCase() === 'emergency')
    setBusy(true)
    try {
      const result = await repo.registerPatient({
        patient: existing && identityConfirmed
          ? existing
          : { fullName: 'Unidentified patient', identityPending: true },
        visit: {
          route: { departmentId: department?.id || null, department: department?.name || 'Emergency', emergency: true },
          emergencyHandoff: { requestedAt: new Date().toISOString() },
        },
        actorId: user.userId,
      })
      setEmergency(false)
      setDone(result)
    } catch (err) {
      toast.error(err.message || 'Could not record the emergency arrival')
    } finally {
      setBusy(false)
    }
  }

  async function book(old,status='scheduled'){
    if(busy)return
    setBusy(true)
    try{
      const clinic=config.departments.find(d=>d.id===(status==='scheduled'?route.departmentId:old.departmentId))
      if(!clinic)throw Error('Select a clinic.')
      const row={...old,branchId:old?.branchId||existing.branchId||user.branchId,patientId:existing.id,
        revision:(old?.revision||0)+1,status,departmentId:clinic.id,
        clinicianId:status==='scheduled'?route.doctorId:old.clinicianId,
        scheduledAt:status==='scheduled'?new Date(when+':00+01:00').toISOString():old.scheduledAt}
      checkBooking(old,row,clinic.booking||{},bookings||[])
      if(old)await repo.update('appointments',old.id,row)
      else await repo.create('appointments',row)
      toast.success('Saved locally. Check sync before confirming.')
    }catch(e){toast.error(e.message)}finally{setBusy(false)}
  }
  async function openVisit(booking=null) {
    const arrival=booking?.patientId ? booking : null
    const route=arrival ? {departmentId:arrival.departmentId,doctorId:arrival.clinicianId,unitId:'',pregnant:currentRoute.pregnant} : currentRoute
    if(arrival && (arrival.patientId!==existing?.id || arrival.status!=='scheduled'))return
    if (busy || (existing && !identityConfirmed)) return
    if (!existing) {
      for (const section of [1, 2]) {
        const errors = registrationErrors(section)
        if (Object.keys(errors).length) {
          setErrors(errors)
          setStep(section)
          return
        }
      }
    }
    const department = routingDepartments(config).find((item) => item.id === route.departmentId)
    if (!department) {
      toast.error('Choose a department before opening the visit.')
      return
    }
    const doctor = eligibleDoctors(doctors, department, route.unitId).find((item) => item.id === route.doctorId)
    if (route.doctorId && !doctor) {
      toast.error('Choose an eligible doctor for this department and unit.')
      return
    }
    const direct = walkInService(department, config)
    const assignment = consultationRoute(department, route.unitId, doctor)
    const referrer = { clinician: (route.refDoctor || '').trim(), facility: (route.refFacility || '').trim(), phone: '' }
    const visit = direct ? {
      symptoms: existing ? [] : form.symptoms,
      route: { departmentId: department.id, department: direct === 'lab' ? 'Laboratory' : 'Pharmacy', doctor: '' },
      hmo: hmo.on ? { scheme: hmo.scheme.trim(), memberId: hmo.memberId.trim() } : null,
      charges: [],
      // Lab walk-ins pay at the Cashier once the lab has billed the tests.
      status: direct === 'lab' ? 'at_cashier' : 'at_pharmacy',
      ...(direct === 'lab' ? { labOnly: true, source: referrer.clinician || referrer.facility ? 'external' : 'walk-in', referrer } : { pharmacyOnly: true }),
      sentFromReception: true,
    } : {
      symptoms: existing ? [] : form.symptoms,
      route: assignment, pregnant:route.pregnant===true,
      hmo: hmo.on ? { scheme: hmo.scheme.trim(), memberId: hmo.memberId.trim() } : null,
      charges: consultationCharges([], assignment, consultationRate(department, doctor?.id)),
    }
    setBusy(true)
    try {
      const patient = existing || {
        firstName: form.firstName.trim(), surname: form.surname.trim(), otherNames: form.otherNames.trim(),
        fullName: [form.firstName, form.surname, form.otherNames].filter(Boolean).join(' '),
        dob: form.dob,
        age: form.age ? Number(form.age) : null,
        sex: form.sex,
        ...registrationContact(form),
        stateOfOrigin: form.stateOfOrigin.trim(),
        tribe: form.tribe.trim(),
        occupation: form.occupation.trim(),
        religion: form.religion.trim(),
        maritalStatus: form.maritalStatus,
        address: form.address.trim(),
        ...(!form.contactOwner || form.contactOwner === 'Patient' ? {kinName:form.kinName.trim(),kinPhone:form.kinPhone.trim()} : {}),
        allergies: allergyItems, symptoms: form.symptoms,
        photo: form.photo,
        ...(candidates.length ? { possibleDuplicateOf: candidates.map((d) => d.id), duplicateReview: 'open' } : {}),
      }
      if(arrival){
        if(arrival.clinicianId!==route.doctorId||arrival.departmentId!==route.departmentId)throw Error('Check the appointment route.')
        checkBooking(arrival,{...arrival,revision:arrival.revision+1,status:'arrived',visitId:'pending'}, {},[])
      }
      const result = await repo.registerPatient({ patient, visit, actorId: user.userId,appointment:arrival })
      toast.success(direct ? `${result.patient.fullName} sent to the ${direct === 'lab' ? 'lab' : 'pharmacy'}` : `Visit opened for ${result.patient.fullName}`)
      if (!existing) clearDraft()
      setDone(result)
      setRegistering(false)
      setExisting(null)
    } catch (err) {
      toast.error(err.message || 'Could not open the visit')
    } finally {
      setBusy(false)
    }
  }

  const confirmBlock = (
    <>
      <Card className="mb-2">
        <CardHead title="Send to">
          <div className="spacer" />
        </CardHead>
        <RoutingFields config={config} route={route} setRoute={setRoute} hmo={hmo} setHmo={setHmo} doctors={doctors} />
      </Card>
    </>
  )

  if (done) {
    return (
      <Card className="status-ok success-card">
        <div className="row">
          <span className="success-mark">
            <Icon name="check" size={22} />
          </span>
          <div>
            <div className="fw-600" style={{ fontSize: 18 }}>Visit opened for {done.patient.fullName}</div>
            {done.visit.emergencyHandoff && <p>Emergency arrival recorded in the queue. Notify the clinical team now using the hospital’s emergency procedure.</p>}
            <div className="text-muted">Patient ID {done.patient.dibiaId} · Visit {done.visit.visitNo}</div>
          </div>
        </div>
        {import.meta.env.VITE_HMS_DEMO_MODE === 'true' && !done.visit.emergencyHandoff && <TrainingDesk key={done.patient.id} patient={done.patient} user={user}/>}
        <div className="row wrap mt-3">
          <Button variant="primary" icon="userPlus" onClick={reset}>Register another patient</Button>
          <Button variant="ghost" icon="queue" onClick={() => navigate(`/${user.hospitalSlug}/queue`)}>View queue</Button>
        </div>
      </Card>
    )
  }

  return (
    <>
      <div className="row wrap mb-3">
          <Button variant="primary" icon="activity" onClick={()=>setEmergency(true)}>Emergency arrival</Button>
          <Button variant="ghost" icon="queue" onClick={()=>navigate(`/${user.hospitalSlug}/queue`)}>View queue</Button>
          <small>Notify the clinical team immediately. No payment or ID required for emergency intake.</small>
      </div>
        {import.meta.env.VITE_HMS_DEMO_MODE === 'true' && !existing && <TrainingDesk user={user} onSelect={()=>setQuery('DBA-7K2M-Q9XA')}/>}
      {walkIn && <WalkInModal config={config} onClose={() => setWalkIn(false)} onDone={() => { setWalkIn(false); setQuery('') }} />}
      {emergency && (
        <Modal title="Emergency arrival" onClose={() => !busy && setEmergency(false)} actions={
          <Button variant="primary" disabled={busy} onClick={openEmergency}>Open emergency visit</Button>
        }>
          <p>{existing && identityConfirmed
            ? `Open an emergency visit for ${existing.fullName}.`
            : 'Open the visit under an unidentified patient record with its own Dibia ID.'}</p>
          <p>Notify the clinical team immediately using the hospital’s emergency procedure.</p>
        </Modal>
      )}
      <Card className="mb-3">
        <details><summary>Older records and imports</summary><LegacyImport patients={patients}/></details>
        {pendingContacts.length > 0 && <details className="follow-up">
          <summary>Contact follow-up · {pendingContacts.length}</summary>
          <p>Confirm identity before adding a phone number.</p>
          {pendingContacts.map(p=><button type="button" key={p.id} onClick={()=>{setQuery(p.dibiaId);setExisting(null)}}>{p.fullName} · {p.dibiaId}</button>)}
        </details>}
        <CardHead title="Returning patient" />
        <div className="search-box">
          <Icon name="search" />
          <input
            aria-label="Search patients"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setExisting(null)
            }}
            placeholder="Search by name, phone number or Dibia ID"
            autoFocus
          />
        </div>

        {query.trim().length >= 2 && !existing && (
          <div className="mt-2">
            {results.length === 0 ? (
              <div className="empty-row">No matching patient found.</div>
            ) : (
              results.map((p) => {
                const lv = lastVisit(p.id)
                return (
                  <button key={p.id} type="button" className="result-row" onClick={() => {
                    setExisting(p)
                    repo.logRecordView({ recordType: 'patient', recordId: p.id, patientId: p.id, patientName: p.fullName, label: 'patient record (reception)', actor: user }).catch(() => {})
                  }}>
                    <span className="grow">
                      <span className="r-title">{p.fullName}</span>
                      <span className="r-sub">
                        {p.dibiaId} · {p.phone || 'No phone'}
                        {ageFrom(p.dob, p.age) != null ? ` · ${ageFrom(p.dob, p.age)} yrs` : ''}
                        {lv ? ` · last visit ${formatDate(lv.openedAt)}` : ''}
                      </span>
                    </span>
                    <Icon name="chevronRight" />
                  </button>
                )
              })
            )}
          </div>
        )}

        {!registering && !existing && hasDraft && draftPrompt}
        {!registering && !existing && (
          <div className="mt-2">
            <div className="row" style={{ gap: 8 }}>
              <Button variant="primary" icon="userPlus" onClick={startNew}>
                Register new patient
              </Button>
              {config.directWalkIns && <Button variant="ghost" icon="activity" onClick={() => setWalkIn(true)}>
                Walk-in for lab or pharmacy
              </Button>}
            </div>
          </div>
        )}
      </Card>

      {existing && (
        <>
          <Card className="mb-2 status-info">
            <div className="row">
              <span className="patient-photo">{existing.photo ? <img src={existing.photo} alt="" /> : <Icon name="user" size={26} />}</span>
              <div className="grow">
                <div className="fw-600" style={{ fontSize: 17 }}>{existing.fullName}</div>
                <div className="text-muted">
                  {existing.dibiaId} · {existing.phone || 'No phone'}
                  {ageFrom(existing.dob, existing.age) != null ? ` · ${ageFrom(existing.dob, existing.age)} yrs` : ''}
                </div>
              </div>
              <Button variant="quiet" onClick={() => setRecord(existing)}>View record</Button>
              <Button variant="quiet" onClick={() => setExisting(null)}>Change</Button>
            </div>
          </Card>
          <IdentityCheck key={existing.id} patient={existing} confirmed={identityConfirmed} onConfirm={setIdentityConfirmed} />
        {import.meta.env.VITE_HMS_DEMO_MODE === 'true' && identityConfirmed && <TrainingDesk key={existing.id} patient={existing} user={user}/>}
          {confirmBlock}
          {identityConfirmed && existing && !existing.identityPending && import.meta.env.VITE_CARE_ENABLED === "true" && import.meta.env.VITE_HMS_DEMO_MODE !== "true" && <ReceptionLink key={existing.id} patientId={existing.id}/>}
          {identityConfirmed && <Card>
            <CardHead title="Appointments · Lagos time"/>
            <details><summary>Book or reschedule</summary>
            <p>Use the clinic and doctor selected above. Choose a new time to book or move.</p>
            <input aria-label="Appointment time" type="datetime-local" value={when} onChange={e=>setWhen(e.target.value)}/>
            <Button disabled={busy||!when||!route.doctorId} onClick={()=>book(null)}>Book</Button></details>
            {(bookings||[]).filter(b=>b.patientId===existing.id && b.status==='scheduled').map(b=><div key={b.id}>
              <p>{config.departments.find(d=>d.id===b.departmentId)?.name} · {doctors.find(d=>d.id===b.clinicianId)?.name}</p>
              <p>SMS preview · {reminder(b)}</p>
              <Button disabled={busy||!when||!route.doctorId} onClick={()=>book(b)}>Move</Button>
              <Button disabled={busy} onClick={()=>book(b,'cancelled')}>Cancel booking</Button>
              <Button disabled={busy||Date.parse(b.scheduledAt)>Date.now()} onClick={()=>book(b,'missed')}>Missed</Button>
              <Button disabled={busy} onClick={()=>openVisit(b)}>Confirm arrival & open visit</Button>
            </div>)}

          </Card>}
          <Button variant="primary" size="lg" className={busy ? 'loading' : undefined} disabled={busy || !identityConfirmed} onClick={()=>openVisit()}>
            {busy ? '' : 'Confirm and open visit'}
          </Button>
        </>
      )}

      {registering && (
        <Card padLg>
          <Steps step={step} onJump={setStep} />

          {duplicates.length > 0 && !dupDismissed && (
            <div className="dup-card status-expiry">
              <div className="fw-600">This patient may already be registered</div>
              {duplicates.slice(0, 3).map((p) => (
                <div key={p.id} className="row-line">
                  <span className="grow">
                    <span className="r-title">{p.fullName}</span>
                    <span className="r-sub">{p.dibiaId} · {p.phone || 'No phone'}</span>
                  </span>
                  <Button size="sm" variant="primary" onClick={() => { setExisting(p); setRegistering(false); setQuery(p.fullName) }}>
                    Use this patient
                  </Button>
                </div>
              ))}
              <Button size="sm" variant="quiet" onClick={() => setDupDismissed(true)}>Register as a new patient</Button>
            </div>
          )}

          {step === 1 && (
            <div className="form-grid">
              {draftPrompt}
              <Field label="First name" htmlFor="firstName" error={errors.firstName} required><Input id="firstName" value={form.firstName} onChange={set('firstName')} autoComplete="given-name" /></Field>
              <Field label="Surname" htmlFor="surname" required><Input id="surname" value={form.surname} onChange={set('surname')} autoComplete="family-name" /></Field>
              <Field label="Other names" htmlFor="otherNames" span2><Input id="otherNames" value={form.otherNames} onChange={set('otherNames')} autoComplete="additional-name" /></Field>
              <Field label="Date of birth" htmlFor="dob" error={errors.dob} hint="Enter the date of birth or provide an estimated age.">
                <Input id="dob" type="date" value={form.dob} max={new Date().toISOString().slice(0, 10)} onChange={set('dob')} />
              </Field>
              <Field label="Age (years)" htmlFor="age" error={errors.age} hint="Required when date of birth is unknown.">
                <Input id="age" type="number" min="0" max="130" step="1" value={form.age} onChange={set('age')} />
              </Field>
              <Field label="Sex" error={errors.sex} required>
                <div className="seg two" role="radiogroup" aria-label="Sex">
                  {[['male', 'Male'], ['female', 'Female']].map(([v, l]) => (
                    <button
                      key={v}
                      id={`sex-${v}`}
                      type="button"
                      role="radio"
                      aria-checked={form.sex === v}
                      onClick={() => setForm((f) => ({ ...f, sex: v }))}
                    >
                      {l}
                    </button>
                  ))}
                </div>
              </Field>
              <Field label="Photo" span2 hint="Optional. Helps confirm identity at the desk.">
                <div className="row">
                  <span className="patient-photo">{form.photo ? <img src={form.photo} alt="" /> : <Icon name="user" size={26} />}</span>
                  <Button variant="ghost" icon="image" onClick={() => photoRef.current?.click()}>
                    {form.photo ? 'Retake photo' : 'Take photo'}
                  </Button>
                  <input ref={photoRef} type="file" accept="image/*" capture="user" hidden onChange={onPhoto} />
                </div>
              </Field>
            </div>
          )}

          {step === 2 && (
            <div className="form-grid">
              <ContactFields id="phone" form={form} set={set} error={errors.contact} />
              <Field label="Address" htmlFor="address" error={errors.address} required={form.contactOwner !== "Unavailable"}>
                <Input id="address" value={form.address} onChange={set('address')} />
              </Field>
              <Field label="State of origin" htmlFor="stateOfOrigin" hint="Optional">
                <Input id="stateOfOrigin" value={form.stateOfOrigin} onChange={set('stateOfOrigin')} />
              </Field>
              {config.sensitiveDemographics && <Field label="Tribe" htmlFor="tribe" hint="Optional">
                <Input id="tribe" value={form.tribe} onChange={set('tribe')} />
              </Field>}
              <Field label="Occupation" htmlFor="occupation" hint="Optional">
                <Input id="occupation" value={form.occupation} onChange={set('occupation')} />
              </Field>
              {config.sensitiveDemographics && <Field label="Religion" htmlFor="religion" hint="Optional">
                <Input id="religion" value={form.religion} onChange={set('religion')} />
              </Field>}
              <Field label="Marital status" htmlFor="maritalStatus" hint="Optional">
                <Select id="maritalStatus" value={form.maritalStatus} onChange={set('maritalStatus')}>
                  <option value="">Choose if provided</option>
                  <option value="single">Single</option>
                  <option value="married">Married</option>
                  <option value="divorced">Divorced</option>
                  <option value="widowed">Widowed</option>
                  <option value="separated">Separated</option>
                </Select>
              </Field>
              {(!form.contactOwner || form.contactOwner === 'Patient') && <>
              <Field label="Next of kin name" htmlFor="kinName" hint="Optional">
                <Input id="kinName" value={form.kinName} onChange={set('kinName')} />
              </Field>
              <Field label="Next of kin phone" htmlFor="kinPhone" hint="Optional">
                <Input id="kinPhone" type="tel" inputMode="tel" value={form.kinPhone} onChange={set('kinPhone')} />
              </Field>
              </>}
              <Field label="Known allergies" htmlFor="allergies" span2 hint="Type an item and press Enter. The pharmacy is warned before dispensing."><TokenInput id="allergies" value={form.allergies} onChange={(value) => setForm((f) => ({ ...f, allergies: value }))} /></Field>
              <Field label="Symptoms" htmlFor="symptoms" span2 hint="Type each symptom and press Enter."><TokenInput id="symptoms" value={form.symptoms} onChange={(value) => setForm((f) => ({ ...f, symptoms: value }))} /></Field>
            </div>
          )}

          {step === 3 && (
            <>
              <div className="summary">
                <div className="sum-block">
                  <div className="sum-head">
                    <span>Identity</span>
                    <Button size="sm" variant="quiet" onClick={() => jump(1)}>Edit</Button>
                  </div>
                  <div className="row">
                    <span className="patient-photo">{form.photo ? <img src={form.photo} alt="" /> : <Icon name="user" size={26} />}</span>
                    <div>
                      <div className="fw-600" style={{ fontSize: 17 }}>{[form.firstName, form.surname, form.otherNames].filter(Boolean).join(' ')}</div>
                      <div className="text-muted">
                        {[form.sex && (form.sex === 'male' ? 'Male' : 'Female'), ageFrom(form.dob, form.age) != null && `${ageFrom(form.dob, form.age)} yrs`].filter(Boolean).join(' · ') || 'Age and sex not recorded'}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="sum-block">
                  <div className="sum-head">
                    <span>Contact</span>
                    <Button size="sm" variant="quiet" onClick={() => jump(2)}>Edit</Button>
                  </div>
                  <div>{form.contactOwner === 'Unavailable' ? form.contactReason : (form.contactOwner || 'Patient') + ' · ' + (form.contactOwner && form.contactOwner !== 'Patient' ? form.kinPhone : form.phone)}</div>
                  <div className="text-muted">{form.address || 'No address'}</div>
                  <div className="text-muted">{[form.stateOfOrigin && `State of origin: ${form.stateOfOrigin}`, config.sensitiveDemographics && form.tribe && `Tribe: ${form.tribe}`, form.occupation && `Occupation: ${form.occupation}`, config.sensitiveDemographics && form.religion && `Religion: ${form.religion}`, form.maritalStatus && `Marital status: ${form.maritalStatus}`].filter(Boolean).join(' · ') || 'No additional demographics recorded'}</div>
                  {allergyItems.length > 0 && <div className="fw-600" style={{ color: 'var(--pill-interaction-fg)' }}>Allergies: {allergyItems.join(', ')}</div>}
                  <div className="text-muted">
                    {form.contactOwner === 'Unavailable' ? null : form.kinName ? `Next of kin: ${form.kinName}${form.kinPhone ? `, ${form.kinPhone}` : ''}` : form.kinPhone ? `Next of kin phone: ${form.kinPhone}` : 'No next of kin'}
                  </div>
                </div>
              </div>

              <div className="mt-2">
                <RoutingFields config={config} route={route} setRoute={setRoute} hmo={hmo} setHmo={setHmo} doctors={doctors} />
              </div>
            </>
          )}

          <div className="fp-actions">
            <Button variant="quiet" onClick={reset}>Cancel</Button>
            {step > 1 && <Button variant="ghost" onClick={() => setStep(step - 1)}>Back</Button>}
            {step < 3 ? (
              <Button variant="primary" iconRight="arrowRight" onClick={next}>Next</Button>
            ) : (
              <Button variant="primary" className={busy ? 'loading' : undefined} disabled={busy} onClick={()=>openVisit()}>
                {busy ? '' : 'Confirm and open visit'}
              </Button>
            )}
          </div>
        </Card>
      )}

      {record && <PatientRecord patient={patients.find((p) => p.id === record.id) || record} onClose={() => setRecord(null)} />}

      <details>
        <summary>Visits without a consultation charge today · Lagos</summary>
        <p>Review emergencies and waived fees before billing. No automatic back charges.</p>
        {missingConsultationFees(visits || []).map(v=><p key={v.id}>{v.visitNo} · {v.route?.department || 'Not assigned'}</p>)}
      </details>
      <div className="section-label">Opened today</div>
      <Card>
        <DataTable
          columns={[
            { key: 'patient', header: 'Patient', render: (v) => (<div><div className="cell-strong">{v.patientName}</div><div className="cell-sub">{v.dibiaId}</div></div>) },
            { key: 'route', header: 'Sent to', render: (v) => v.route?.department || 'Not assigned' },
            { key: 'time', header: 'Opened', render: (v) => relativeTime(v.openedAt) },
            {
              key: 'status',
              header: 'Status',
              render: (v) => {
                const s = STATUS_BY_KEY[v.status]
                return <Pill tone={s?.tone || 'inactive'}>{s?.label || 'Closed'}</Pill>
              },
            },
          ]}
          rows={todays}
          empty={<div className="empty-row">No visits opened today yet.</div>}
        />
      </Card>
    </>
  )
}
