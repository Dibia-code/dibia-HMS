import { allergySource } from '@/lib/interactions'
import { useMemo, useState } from 'react'
import { Button, Field, Input, Modal } from '@/components'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { uuid } from '@/lib/id'
import { medicationAlerts } from '@/lib/interactions'
import { activeMedicines, genericFor } from '@/lib/activeMedicines'
import './ConsultationPrescription.css'

const newLine = () => ({ key: uuid(), drugName: '', dose: '', frequency: '', duration: '', qty: '' })

export default function ConsultationPrescription({ visit, patient, encounterId, onClose, onSent }) {
  const { user } = useAuth()
  const repo = useRepo()
  const { data: products } = useLiveQuery(() => repo.list('products'), [repo])
  const { data: prescriptions } = useLiveQuery(() => repo.list('prescriptions'), [repo])
  const { data: visits } = useLiveQuery(() => repo.list('visits'), [repo])
  const [lines, setLines] = useState(() => [newLine()])
  const [acknowledged, setAcknowledged] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const current = useMemo(() => activeMedicines({ patientId: patient.id, prescriptions: prescriptions || [], visits: visits || [], products: products || [] }),
    [patient.id, prescriptions, visits, products])
  const alerts = useMemo(() => medicationAlerts({
    allergies: allergySource(patient),
    drugs: lines.filter((line) => line.drugName.trim()).map((line) => ({ name: line.drugName.trim(), generic: genericFor(line.drugName.trim(), products) })),
    current,
  }), [patient, lines, products, current])
  // The acknowledgement covers exactly the alerts on screen; any new alert needs a fresh tick.
  const alertKey = alerts.map((alert) => alert.id).join(',')
  const alertsAcknowledged = !alerts.length || acknowledged === alertKey

  async function send() {
    if (busy) return
    if (!alertsAcknowledged) {
      setError('Review the safety alerts and tick the box to confirm before sending.')
      return
    }
    if (lines.some((line) => !line.drugName.trim() || !line.dose.trim() || !line.frequency.trim() ||
        !line.duration.trim() || !Number.isSafeInteger(Number(line.qty)) || Number(line.qty) < 1)) {
      setError('Enter the medicine, dose, frequency, duration and a whole quantity on every line.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await repo.createPrescription({
        visit, patient, encounterId, source: 'dibia', prescriber: user.name, actor: { id: user.userId, name: user.name }, acknowledgedAlerts: alerts,
        lines: lines.map(({ drugName, dose, frequency, duration, qty }) => ({
          genericName: genericFor(drugName.trim(), products), drugName: drugName.trim(), dose: dose.trim(), frequency: frequency.trim(), duration: duration.trim(), qty: Number(qty),
          productId: (products || []).find((product) => product.name.toLowerCase() === drugName.trim().toLowerCase())?.id ?? null,
        })),
      })
      onSent()
    } catch (err) {
      setError(err.message || 'Could not send the prescription.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      wide
      className="consultation-prescription"
      title="Write prescription"
      onClose={() => !busy && onClose()}
      actions={(
        <>
          <Button variant="quiet" disabled={busy} onClick={onClose}>Cancel</Button>
          <Button variant="primary" disabled={busy || !alertsAcknowledged} onClick={send}>{busy ? 'Sending…' : 'Send to pharmacy'}</Button>
        </>
      )}
    >
      <div className="prescription-patient">
        <strong>{patient.fullName}</strong>
        <div className="text-muted">{patient.dibiaId} · Visit {visit.visitNo}</div>
        {!!patient.allergies?.length && (
          <p className="prescription-allergies">
            <strong>Recorded allergies</strong>
            <span>{Array.isArray(patient.allergies) ? patient.allergies.join(', ') : patient.allergies}</span>
          </p>
        )}
      </div>
      <datalist id="consultation-medicines">
        {(products || []).map((product) => <option key={product.id} value={product.name} />)}
      </datalist>
      <div className="prescription-medicines">
        {lines.map((line, index) => (
          <section key={line.key} className="prescription-medicine" role="group" aria-labelledby={`${line.key}-heading`}>
            <div className="prescription-medicine-header">
              <h3 id={`${line.key}-heading`}>Medicine {index + 1}</h3>
              {lines.length > 1 && (
                <Button variant="quiet" size="sm" aria-label={`Remove medicine ${index + 1}`} disabled={busy}
                  onClick={() => setLines((items) => items.filter((item) => item.key !== line.key))}>
                  Remove
                </Button>
              )}
            </div>
            <div className="prescription-fields">
              {Object.entries({ drugName: 'Medicine name', dose: 'Dose', frequency: 'Frequency', duration: 'Duration', qty: 'Quantity to dispense' }).map(([key, label]) => (
                <div key={key} className={`prescription-field prescription-field-${key}`}>
                  <Field label={label} htmlFor={`${line.key}-${key}`} required>
                    <Input id={`${line.key}-${key}`} list={key === 'drugName' ? 'consultation-medicines' : undefined}
                      type={key === 'qty' ? 'number' : 'text'} min={key === 'qty' ? 1 : undefined} disabled={busy} value={line[key]}
                      onChange={(event) => setLines((items) => items.map((item) => item.key === line.key ? { ...item, [key]: event.target.value } : item))} />
                  </Field>
                </div>
              ))}
            </div>
          </section>
        ))}
        <Button variant="ghost" className="prescription-add" disabled={busy}
          onClick={() => setLines((items) => [...items, newLine()])}>
          Add medicine
        </Button>
        {alerts.length > 0 && (
          <div className="prescription-alerts" role="alert">
            <strong>Safety alerts ({alerts.length})</strong>
            <ul>
              {alerts.map((alert) => (
                <li key={alert.id} className={`prescription-alert prescription-alert-${alert.severity}`}>
                  <span className="prescription-alert-kind">{alert.kind === 'allergy' ? 'Allergy' : alert.kind === 'duplicate' ? 'Duplicate' : 'Interaction'}{alert.severity === 'major' ? ' · major' : ''}</span>
                  {alert.message}
                </li>
              ))}
            </ul>
            <label className="prescription-alert-ack">
              <input type="checkbox" disabled={busy} checked={acknowledged === alertKey}
                onChange={(event) => setAcknowledged(event.target.checked ? alertKey : '')} />
              I have reviewed these alerts and want to send this prescription. The pharmacist will also see them.
            </label>
          </div>
        )}
        {error && <p className="prescription-error" role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
