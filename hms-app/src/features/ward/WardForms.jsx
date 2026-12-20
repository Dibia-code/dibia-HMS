import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components'
import { formatWAT, fromWAT, watInput } from './wardTiming'
import { COVER_LABELS } from '../../../../backend/src/ward-chart.js'

export function WardField({ label, children }) {
  return <label className="ward-field"><span>{label}</span>{children}</label>
}

export function WardForm({ title, children, blocked, onSave, submit }) {
  return <form className="ward-form" onSubmit={(event) => {
    event.preventDefault()
    const form = event.currentTarget
    const values = Object.fromEntries(new FormData(form))
    void onSave(values).then((saved) => { if (saved) form.reset() })
  }}>
    <fieldset disabled={blocked}>
      <legend>{title}</legend>
      <div className="ward-fields">{children}</div>
      <Button type="submit" variant="primary" size="sm">{submit}</Button>
    </fieldset>
  </form>
}

// `at` (ms) prefills the time, e.g. when a nurse or doctor taps an empty slot on a chart.
export function ActualTime({ clock, at }) {
  const input = useRef(null)
  useEffect(() => { if (at && input.current) input.current.value = new Date(at + 3600000).toISOString().slice(0, 19) }, [at])
  return <div>
    <WardField label="Actual time (WAT)">
      <input ref={input} name="actualAt" type="datetime-local" step="1" required />
    </WardField>
    <Button size="sm" variant="quiet" onClick={() => {
      input.current.value = new Date(clock + 3600000).toISOString().slice(0, 19)
    }}>Use current WAT time</Button>
  </div>
}

export function Note({ label = 'Note', name = 'note', required = true }) {
  return <WardField label={label}><textarea name={name} rows="2" required={required} maxLength="2000" /></WardField>
}

export function OrderForm({ disabled, onSave, reconciliation, patientSupplyEnabled }) {
  const [mode, setMode] = useState('scheduled')
  const [source, setSource] = useState('hospital')
  return <WardForm title="New ward medication order" blocked={disabled} submit="Sign medication order" onSave={(values) => onSave({
    ...values, mode, source, kind: 'order',
    times: values.times?.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => fromWAT(line.replace(' ', 'T'))),
  })}>
    <WardField label="Medicine and strength"><input name="medicine" required maxLength="500" /></WardField>
    <WardField label="Dose with units"><input name="dose" required maxLength="500" /></WardField>
    <WardField label="Route"><input name="route" required maxLength="500" /></WardField>
    <WardField label="Order type"><select value={mode} onChange={(event) => setMode(event.target.value)}>
      <option value="scheduled">Scheduled</option><option value="once">One-off</option><option value="prn">PRN (as needed)</option>
    </select></WardField>
    {mode === 'prn' ? <>
      <WardField label="PRN indication"><input name="indication" required maxLength="500" /></WardField>
      <WardField label="Minimum interval (minutes)"><input name="interval" type="number" min="1" required /></WardField>
      <WardField label="Maximum doses per rolling 24 hours"><input name="maxDoses" type="number" min="1" required /></WardField>
    </> : <>
      {mode === 'once' ? <WardField label="Due time (WAT)"><input name="times" type="datetime-local" required /></WardField> :
        <WardField label="Due times (WAT), one per line"><textarea name="times" required rows="3" placeholder="YYYY-MM-DD HH:MM" /></WardField>}
      <WardField label="Approved early window (minutes)"><input name="earlyMinutes" type="number" min="0" max="1440" required /></WardField>
      <WardField label="Minutes after due time before overdue"><input name="dueMinutes" type="number" min="0" max="1440" required /></WardField>
    </>}
    <WardField label="Authorised supply"><select value={source} onChange={(event) => setSource(event.target.value)}>
      <option value="hospital">Hospital stock</option>
      {patientSupplyEnabled && <option value="patient">Patient-brought medicine</option>}
    </select></WardField>
    {source === 'patient' && <WardField label="Linked reconciliation and supply verification"><select name="reconciliationId" required>
      <option value="">Select verified medicine</option>
      {reconciliation.filter((entry) => entry.verifiedSupply).map((entry) => <option key={entry.id} value={entry.id}>{entry.medicine} · {formatWAT(entry.actualAt)}</option>)}
    </select></WardField>}
  </WardForm>
}

// Used on a coverage gap when no RN is on duty: a doctor or nursing-support staff member takes the
// ward themselves. Nursing support must name the supervising doctor or nurse.
export function TakeDutyForm({ disabled, onSave, clock, coverKind }) {
  return <WardForm title={`Take ward duty as ${COVER_LABELS[coverKind] || 'ward cover'}`} blocked={disabled} submit="Take ward duty"
    onSave={(values) => onSave({ ...values, kind: 'take-duty', end: fromWAT(values.end) })}>
    <WardField label="Shift end (WAT), within 24 hours"><input name="end" type="datetime-local" defaultValue={watInput(clock + 12 * 3600000)} required /></WardField>
    {coverKind === 'support' && <WardField label="Supervising doctor or nurse"><input name="supervisor" required maxLength="500" placeholder="e.g. Dr. Okafor (on call, 0803…)" /></WardField>}
    <Note label="Notes (optional)" required={false} />
  </WardForm>
}

export function HandoverForm({ disabled, onSave, eligible, clock }) {
  return <WardForm title="Offer shift handover" blocked={disabled} submit="Offer handover" onSave={(values) =>
    onSave({ ...values, kind: 'offer', start: fromWAT(values.start), end: fromWAT(values.end) })}>
    <WardField label="Incoming nurse or ward cover"><select name="staffId" required>
      <option value="">Select staff</option>{eligible.filter((person) => person.verified).map((person) =>
        <option key={person.id} value={person.id}>{person.name}{person.coverKind && person.coverKind !== 'rn' ? ` · ${COVER_LABELS[person.coverKind]}` : ''}</option>)}
    </select></WardField>
    <WardField label="Earliest acceptance (WAT)"><input name="start" type="datetime-local" defaultValue={watInput(clock)} required /></WardField>
    <WardField label="Shift end (WAT)"><input name="end" type="datetime-local" required /></WardField>
    <Note label="Operational handover instructions" />
  </WardForm>
}
