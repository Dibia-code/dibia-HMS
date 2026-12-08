import { useState } from 'react'
import { Button, Field, Input, Modal } from '@/components'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { uuid } from '@/lib/id'
import './ConsultationPrescription.css'

const newLine = () => ({ key: uuid(), drugName: '', dose: '', frequency: '', duration: '', qty: '' })

export default function ConsultationPrescription({ visit, patient, encounterId, onClose, onSent }) {
  const { user } = useAuth()
  const repo = useRepo()
  const { data: products } = useLiveQuery(() => repo.list('products'), [repo])
  const [lines, setLines] = useState(() => [newLine()])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function send() {
    if (busy) return
    if (lines.some((line) => !line.drugName.trim() || !line.dose.trim() || !line.frequency.trim() ||
        !line.duration.trim() || !Number.isSafeInteger(Number(line.qty)) || Number(line.qty) < 1)) {
      setError('Enter the medicine, dose, frequency, duration and a whole quantity on every line.')
      return
    }
    setError('')
    setBusy(true)
    try {
      await repo.createPrescription({
        visit, patient, encounterId, source: 'dibia', prescriber: user.name, actor: { id: user.userId, name: user.name },
        lines: lines.map(({ drugName, dose, frequency, duration, qty }) => ({
          drugName: drugName.trim(), dose: dose.trim(), frequency: frequency.trim(), duration: duration.trim(), qty: Number(qty),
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
          <Button variant="primary" disabled={busy} onClick={send}>{busy ? 'Sending…' : 'Send to pharmacy'}</Button>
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
        {error && <p className="prescription-error" role="alert">{error}</p>}
      </div>
    </Modal>
  )
}
