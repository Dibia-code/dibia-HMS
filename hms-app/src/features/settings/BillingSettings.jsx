import {levels,decisions} from '../../../../backend/src/shared/doctor-level.js'
import { useEffect, useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { PERM } from '@/auth/permissions'
import { useRepo, useSyncEngine } from '@/data/RepositoryContext'
import { useHospital } from '@/hooks/useHospital'
import { useToast, Card, CardHead, Button, Field, Input, Select, Switch } from '@/components'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { activeDoctors, DEPARTMENT_CATALOG } from '@/lib/consultation'
import { uuid } from '@/lib/id'
import './billing-settings.css'

function DoctorRoster({ destination, doctors, canManage, onChange, unit = false }) {
  const ids = destination.doctorIds
  const restricted = Array.isArray(ids)
  const eligibleCount = restricted ? doctors.filter(({ id }) => ids.includes(id)).length : doctors.length
  return <fieldset className="billing-roster">
    <legend>Doctors for {destination.name || 'this destination'}</legend>
    <p className="text-muted">
      {unit ? 'This unit can use the department roster or narrow it to selected doctors.' : 'Choose which doctors Reception can assign in this department.'}
    </p>
    <label className="billing-roster-toggle">
      <input type="checkbox" checked={restricted} disabled={!canManage}
        onChange={(event) => onChange(event.target.checked ? [] : undefined)} />
      Limit assignments to selected doctors
    </label>
    <p className="billing-roster-status" role="status">
      {eligibleCount === 0 ? 'No eligible doctors. Reception can still leave the visit unassigned.' :
        restricted ? `${eligibleCount} eligible of ${doctors.length}` :
          unit ? `Uses department roster · ${eligibleCount} eligible` : `All active doctors · ${eligibleCount} eligible`}
    </p>
    {restricted && doctors.length > 0 && <div className="billing-roster-options">
      {doctors.map((doctor) => <label key={doctor.id} className="billing-roster-option">
        <input type="checkbox" checked={ids.includes(doctor.id)} disabled={!canManage}
          onChange={(event) => onChange(event.target.checked ? [...ids, doctor.id] : ids.filter((id) => id !== doctor.id))} />
        {doctor.name}
      </label>)}
    </div>}
  </fieldset>
}

export default function BillingSettings() {
  const { user, can } = useAuth()
  const repo = useRepo()
  const sync = useSyncEngine()
  const toast = useToast()
  const { hospital, config } = useHospital()
  const canManage = can(PERM.SETTINGS_MANAGE)

  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: roles } = useLiveQuery(() => repo.list('staff_roles'), [repo])
  const doctors = activeDoctors(staff, roles)
  const [policy,setPolicy]=useState(null)
  const currentPolicy=policy??config.doctorPolicy
  const [limit,setLimit]=useState(null)
  const [catalogName, setCatalogName] = useState('')
  const [departments, setDepartments] = useState(null)
  const [levy, setLevy] = useState(null)
  const [vat, setVat] = useState(null)
  const [adm, setAdm] = useState(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!hospital || departments) return
    setDepartments((Array.isArray(config.departments) ? config.departments : []).map((d) => ({ ...d, fee: String(d.fee ?? 0) })))
    setLevy({ ...config.levy, amount: String(config.levy.amount) })
    setVat({ ...config.vat, rate: String(config.vat.rate) })
    setAdm({ fee: String(config.admission.fee), bedPerDay: String(config.admission.bedPerDay) })
  }, [hospital, config, departments])

  if (!departments || !adm) return null

  const num = (v) => {
    const n = Number(String(v).replace(/,/g, ''))
    return Number.isFinite(n) && n >= 0 ? n : 0
  }

  function updateDepartment(id, patch) {
    setDepartments((items) => items.map((item) => item.id === id ? { ...item, ...patch } : item))
  }

  function addDepartment(name = '') {
    setDepartments((items) => [...items, { id: `dept_${uuid()}`, name, fee: '0', units: [] }])
    setCatalogName('')
  }

  async function save() {
    const rate = (value) => /^\d+(?:\.\d{1,2})?$/.test(String(value).trim())
    if (departments.some((department) => !rate(department.fee) ||
      Object.values(department.doctorFees || {}).some((fee) => fee !== '' && !rate(fee)))) {
      toast.error('Enter non-negative fees with up to two decimal places.')
      return
    }
    setBusy(true)
    try {
      const settings = {
        departments: departments
          .filter((d) => d.name.trim())
          .map((d) => ({
            ...d, name: d.name.trim(), fee: num(d.fee),
            units: (d.units || []).filter((unit) => unit.name.trim()).map((unit) => ({ ...unit, name: unit.name.trim() })),
            doctorFees: Object.fromEntries(Object.entries(d.doctorFees || {}).filter(([, fee]) => fee !== '').map(([id, fee]) => [id, num(fee)])),
          })),
        levy: { enabled: levy.enabled, name: levy.name.trim() || 'Hospital levy', amount: num(levy.amount), showOnBill: levy.showOnBill, appliesTo: levy.appliesTo },
        vat: { enabled: vat.enabled, rate: num(vat.rate), mode: vat.mode },
        admission: { fee: num(adm.fee), bedPerDay: num(adm.bedPerDay) },
      }
      if (sync.remote?.configured) {
        const response = await sync.remote.request(`${sync.remote.baseUrl}/settings/hospital`, {
          method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ departments: settings.departments,...(policy?{doctorPolicy:policy}:{}),...(limit===null?{}:{waiverLimit:Number(limit)}) }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.message || 'Could not save consultation rates')
        window.dispatchEvent(new CustomEvent('dibia:hospital-settings-updated', { detail: result.settings }))
      }
      await repo.update('hospitals', user.hospitalId, {...settings,...(policy?{doctorPolicy:policy}:{})})
      toast.success('Billing settings saved')
    } catch (err) {
      toast.error(err.message || 'Could not save billing settings')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack-gap">
      {!canManage && <div className="lock-note">Only the hospital admin can change billing settings.</div>}

      <Card>
        <fieldset disabled={!canManage}>
          <legend>Clinical permissions · Unassigned doctors can draft only</legend>
          {doctors.map(d=>{
            const id=d.authUserId||d.id
            return <label key={id}>{d.name}
              <select value={currentPolicy.levels[id]||''} onChange={e=>setPolicy({...currentPolicy,levels:{...currentPolicy.levels,[id]:e.target.value}})}>
                <option value="" disabled>Unassigned</option>
                {levels.map(l=><option key={l} value={l}>{l.replace('_',' ')}</option>)}
              </select>
            </label>
          })}
          <p>Require a registrar or consultant to perform these actions</p>
          {decisions.map(task=><label key={task}><input type="checkbox" checked={currentPolicy.senior.includes(task)}
            onChange={e=>setPolicy({...currentPolicy,senior:e.target.checked?[...currentPolicy.senior,task]:currentPolicy.senior.filter(t=>t!==task)})}/>{task} </label>)}
        </fieldset>
        <label>Social welfare limit per visit (₦, zero disables approvals)
          <input type="number" min="0" step="1" disabled={!canManage||!sync.remote?.configured} value={limit??config.waiverLimit} onChange={e=>setLimit(e.target.value)}/>
        </label>
        <CardHead title="Consultation fees by department" />
        <div className="stack-gap">
          {departments.map((d, i) => (
            <div key={d.id} className="stack-gap">
              <div className="form-grid">
              <Field label={i === 0 ? 'Department' : undefined} htmlFor={`dn-${d.id}`}>
                <Input id={`dn-${d.id}`} disabled={!canManage} value={d.name} onChange={(e) => setDepartments(departments.map((x) => (x.id === d.id ? { ...x, name: e.target.value } : x)))} />
              </Field>
              <Field label={i === 0 ? 'Fee (naira)' : undefined} htmlFor={`df-${d.id}`}>
                <Input id={`df-${d.id}`} disabled={!canManage} inputMode="decimal" value={d.fee} onChange={(e) => setDepartments(departments.map((x) => (x.id === d.id ? { ...x, fee: e.target.value } : x)))} />
              </Field>
              </div>
              <details className="billing-department-details">
                <summary>Units and doctor fees for {d.name || 'new department'}</summary>
                <fieldset disabled={!canManage}>
                  <legend>Appointment days · Lagos</legend>
                  {['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((label,day)=>{
                    const days=d.booking?.days??[1,2,3,4,5]
                    return <label key={label}><input type="checkbox" checked={days.includes(day)}
                      onChange={e=>updateDepartment(d.id,{booking:{limit:d.booking?.limit??20,days:e.target.checked?[...days,day]:days.filter(x=>x!==day)}})}/>{label} </label>
                  })}
                  <label>Daily limit per doctor <input type="number" min="0" max="500" value={d.booking?.limit??20}
                    onChange={e=>updateDepartment(d.id,{booking:{days:d.booking?.days??[1,2,3,4,5],limit:Number(e.target.value)}})}/></label>
                </fieldset>
                <DoctorRoster destination={d} doctors={doctors} canManage={canManage}
                  onChange={(doctorIds) => updateDepartment(d.id, { doctorIds })} />
                <section className="stack-gap">
                  <h4>Consultation rates</h4>
                  <div className="form-grid">
                  {doctors.map((doctor) => <Field key={doctor.id} label={`${doctor.name} fee (naira)`} htmlFor={`fee-${d.id}-${doctor.id}`} hint="Blank uses the department fee">
                    <Input id={`fee-${d.id}-${doctor.id}`} disabled={!canManage} inputMode="decimal" value={d.doctorFees?.[doctor.id] ?? ''}
                      onChange={(event) => updateDepartment(d.id, { doctorFees: { ...d.doctorFees, [doctor.id]: event.target.value } })} />
                  </Field>)}
                  </div>
                </section>
                <section className="stack-gap">
                  <h4>Units</h4>
                  {(d.units || []).map((unit) => <div key={unit.id} className="billing-unit stack-gap">
                    <Field label="Unit name" htmlFor={unit.id}>
                      <Input id={unit.id} disabled={!canManage} value={unit.name} onChange={(event) => updateDepartment(d.id, {
                        units: d.units.map((item) => item.id === unit.id ? { ...item, name: event.target.value } : item),
                      })} />
                    </Field>
                    <DoctorRoster unit destination={unit} doctors={doctors.filter((doctor) => !d.doctorIds || d.doctorIds.includes(doctor.id))}
                      canManage={canManage} onChange={(doctorIds) => updateDepartment(d.id, {
                        units: d.units.map((item) => item.id === unit.id ? { ...item, doctorIds } : item),
                      })} />
                  </div>)}
                {canManage && <div className="row wrap">
                  <Select aria-label={`Suggested units for ${d.name}`} value="" onChange={(event) => {
                    if (event.target.value) updateDepartment(d.id, { units: [...(d.units || []), { id: uuid(), name: event.target.value }] })
                  }}>
                    <option value="">Choose a suggested unit</option>
                    {(DEPARTMENT_CATALOG[d.name] || []).filter((name) => !(d.units || []).some((unit) => unit.name === name))
                      .map((name) => <option key={name}>{name}</option>)}
                  </Select>
                  <Button variant="quiet" onClick={() => updateDepartment(d.id, { units: [...(d.units || []), { id: uuid(), name: '' }] })}>Add custom unit</Button>
                </div>}
                </section>
              </details>
            </div>
          ))}
          {canManage && (
            <div className="row wrap">
              <Select aria-label="Department catalogue" value={catalogName} onChange={(event) => setCatalogName(event.target.value)}>
                <option value="">Choose a department</option>
                {Object.keys(DEPARTMENT_CATALOG).filter((name) => !departments.some((department) => department.name.toLowerCase() === name.toLowerCase()))
                  .map((name) => <option key={name}>{name}</option>)}
              </Select>
              <Button variant="quiet" disabled={!catalogName} onClick={() => addDepartment(catalogName)}>Add selected department</Button>
              <Button variant="quiet" icon="plus" onClick={() => addDepartment()}>Add custom department</Button>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <CardHead title="Admission and bed fees" />
        <div className="form-grid">
          <Field label="Admission fee (naira, once)" htmlFor="adm-fee"><Input id="adm-fee" disabled={!canManage} inputMode="decimal" value={adm.fee} onChange={(e) => setAdm({ ...adm, fee: e.target.value })} /></Field>
          <Field label="Bed fee per day (naira)" htmlFor="adm-bed" hint="The daily levy is added for each day of stay."><Input id="adm-bed" disabled={!canManage} inputMode="decimal" value={adm.bedPerDay} onChange={(e) => setAdm({ ...adm, bedPerDay: e.target.value })} /></Field>
        </div>
      </Card>

      <Card>
        <CardHead title="Levy" />
        <div className="toggle-row">
          <div>
            <div className="tname">Charge a levy on outpatient visits</div>
            <div className="tsub">Added once per visit alongside the consultation fee.</div>
          </div>
          <Switch checked={levy.enabled} disabled={!canManage} onChange={(enabled) => setLevy({ ...levy, enabled })} />
        </div>
        {levy.enabled && (
          <>
            <div className="form-grid mt-2">
              <Field label="Levy name" htmlFor="levy-name">
                <Input id="levy-name" disabled={!canManage} value={levy.name} onChange={(e) => setLevy({ ...levy, name: e.target.value })} />
              </Field>
              <Field label="Applies to" htmlFor="levy-scope" hint="Outpatients pay it once a visit. Inpatients pay it for each day of stay.">
                <Select id="levy-scope" disabled={!canManage} value={levy.appliesTo || 'both'} onChange={(e) => setLevy({ ...levy, appliesTo: e.target.value })}>
                  <option value="both">Outpatients and inpatients</option>
                  <option value="outpatient">Outpatients only</option>
                  <option value="inpatient">Inpatients only</option>
                </Select>
              </Field>
              <Field label="Amount (naira)" htmlFor="levy-amount">
                <Input id="levy-amount" disabled={!canManage} inputMode="decimal" value={levy.amount} onChange={(e) => setLevy({ ...levy, amount: e.target.value })} />
              </Field>
            </div>
            <div className="toggle-row">
              <div>
                <div className="tname">Show the levy as its own line on bills</div>
                <div className="tsub">When off, the levy is included in the consultation fee.</div>
              </div>
              <Switch checked={levy.showOnBill} disabled={!canManage} onChange={(showOnBill) => setLevy({ ...levy, showOnBill })} />
            </div>
          </>
        )}
      </Card>

      <Card>
        <CardHead title="VAT" />
        <div className="toggle-row">
          <div>
            <div className="tname">Apply VAT to standard-rated items</div>
            <div className="tsub">Under the Nigeria Tax Act 2025, medical services, medicines and medical consumables are zero-rated, so consultations, lab tests, bed days and drugs carry no VAT. Only items set to Standard (for example non-medical retail goods) are taxed. Each product&apos;s VAT class is set in Inventory; your accountant confirms the classification.</div>
          </div>
          <Switch checked={vat.enabled} disabled={!canManage} onChange={(enabled) => setVat({ ...vat, enabled })} />
        </div>
        {vat.enabled && (
          <div className="form-grid mt-2">
            <Field label="Standard VAT rate (%)" htmlFor="vat-rate" hint="Nigeria's standard rate is 7.5%.">
              <Input id="vat-rate" disabled={!canManage} inputMode="decimal" value={vat.rate} onChange={(e) => setVat({ ...vat, rate: e.target.value })} />
            </Field>
            <Field label="How VAT shows on the bill" htmlFor="vat-mode">
              <Select id="vat-mode" disabled={!canManage} value={vat.mode || 'exclusive'} onChange={(e) => setVat({ ...vat, mode: e.target.value })}>
                <option value="exclusive">Added on top, as its own line</option>
                <option value="inclusive">Already inside the prices, shown as a note</option>
              </Select>
            </Field>
          </div>
        )}
      </Card>

      {canManage && (
        <div>
          <Button variant="primary" className={busy ? 'loading' : undefined} disabled={busy} onClick={save}>{busy ? '' : 'Save billing settings'}</Button>
        </div>
      )}
    </div>
  )
}
