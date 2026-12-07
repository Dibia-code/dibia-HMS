import { useState } from 'react'
import { Button, Field, Input, Modal } from '@/components'
import { useAuth } from '@/auth/AuthContext'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { uuid } from '@/lib/id'

const newLine = () => ({ key: uuid(), drugName: '', dose: '', frequency: '', duration: '', qty: '' })

export default function ConsultationPrescription({ visit, patient, onClose, onSent }) {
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
        visit, patient, source: 'dibia', prescriber: user.name, actor: { id: user.userId, name: user.name },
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

  return <Modal wide title={`Prescription for ${patient.fullName}`} onClose={() => !busy && onClose()}
    actions={<Button variant="primary" disabled={busy} onClick={send}>Send to pharmacy</Button>}>
    <p>{patient.dibiaId} · Visit {visit.visitNo}</p>
    {!!patient.allergies?.length && <p>Recorded allergies: {Array.isArray(patient.allergies) ? patient.allergies.join(', ') : patient.allergies}</p>}
    <datalist id="consultation-medicines">{(products || []).map((product) => <option key={product.id} value={product.name} />)}</datalist>
    <div className="stack-gap">
      {lines.map((line, index) => <fieldset key={line.key} className="form-grid">
        <legend>Medicine {index + 1}</legend>
        {Object.entries({ drugName: 'Medicine name', dose: 'Dose', frequency: 'Frequency', duration: 'Duration', qty: 'Quantity to dispense' }).map(([key, label]) => (
          <Field key={key} label={label} htmlFor={`${line.key}-${key}`} required>
            <Input id={`${line.key}-${key}`} list={key === 'drugName' ? 'consultation-medicines' : undefined}
              type={key === 'qty' ? 'number' : 'text'} min={key === 'qty' ? 1 : undefined} disabled={busy} value={line[key]}
              onChange={(event) => setLines((items) => items.map((item) => item.key === line.key ? { ...item, [key]: event.target.value } : item))} />
          </Field>
        ))}
        {lines.length > 1 && <Button variant="quiet" disabled={busy} onClick={() => setLines((items) => items.filter((item) => item.key !== line.key))}>Remove medicine</Button>}
      </fieldset>)}
      {error && <p role="alert">{error}</p>}
      <Button variant="quiet" disabled={busy} onClick={() => setLines((items) => [...items, newLine()])}>Add medicine</Button>
    </div>
  </Modal>
}
