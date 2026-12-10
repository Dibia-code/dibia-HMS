import { useState } from 'react'
import { useRepo, useSyncEngine } from '@/data/RepositoryContext'
import { Modal, Button, Field, Input } from '@/components'
import { apiBase } from '@/lib/apiBase'
import { hmsBackendAuthEnabled } from '@/lib/runtimeMode'

// Clinical alerts that need their own written reason before a pharmacist can override them.
const NEEDS_REASON = ['interaction', 'allergy', 'duplicate']
const itemKey = (it, i) => it.id || `${it.kind}-${i}`

// Each alert is acknowledged on its own (checkbox), and every clinical alert has its own reason.
// Expired stock is never offered here: it is a hard stop.
export function ApprovalModal({ title, items, onApproved, onCancel }) {
  const repo = useRepo()
  const sync = useSyncEngine()
  const [pin, setPin] = useState('')
  const [checked, setChecked] = useState({})
  const [reasons, setReasons] = useState({})
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function confirm() {
    const unchecked = items.filter((it, i) => !checked[itemKey(it, i)])
    if (unchecked.length) return setError(`Tick each alert to confirm you reviewed it (${unchecked.length} left).`)
    const noReason = items.filter((it, i) => NEEDS_REASON.includes(it.kind) && String(reasons[itemKey(it, i)] || '').trim().length < 3)
    if (noReason.length) return setError(`Give a reason for each clinical alert (${noReason.length} missing).`)
    setBusy(true)
    setError('')
    try {
      let approver
      if (hmsBackendAuthEnabled() && navigator.onLine) {
        const response = await sync.remote.request(`${apiBase()}/pharmacy/approval-pin/verify`, {
          method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ pin: pin.trim() }),
        })
        const result = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(result.message || 'Could not verify the pharmacist PIN')
        approver = result.approver
      } else {
        approver = await repo.verifyApprover(pin.trim())
      }
      if (!approver) {
        setError('That PIN does not belong to a pharmacist on this hospital')
        return
      }
      const decided = items.map((it, i) => ({ ...it, key: itemKey(it, i), reason: String(reasons[itemKey(it, i)] || '').trim() }))
      onApproved({ approver, items: decided, reasons: Object.fromEntries(decided.map((it) => [it.key, it.reason])) })
    } catch (cause) {
      setError(cause.message || 'Could not verify the pharmacist PIN')
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      title={title}
      onClose={onCancel}
      labelledBy="approval-title"
      actions={
        <>
          <Button variant="ghost" onClick={onCancel}>Cancel</Button>
          <Button variant="primary" onClick={confirm} disabled={busy || pin.length < 4}>Approve</Button>
        </>
      }
    >
      <ul className="approval-list">
        {items.map((it, i) => {
          const key = itemKey(it, i)
          return (
            <li key={key} className={NEEDS_REASON.includes(it.kind) ? 'magenta' : 'amber'}>
              <label className="approval-check">
                <input type="checkbox" checked={!!checked[key]} onChange={(e) => { setChecked({ ...checked, [key]: e.target.checked }); setError('') }} />
                <span>{it.text}</span>
              </label>
              {NEEDS_REASON.includes(it.kind) && (
                <Input className="approval-reason" aria-label={`Reason for overriding: ${it.text}`} placeholder="Reason for going ahead with this alert"
                  value={reasons[key] || ''} onChange={(e) => { setReasons({ ...reasons, [key]: e.target.value }); setError('') }} />
              )}
            </li>
          )
        })}
      </ul>
      <div className="stack-gap mt-2">
        <Field label="Pharmacist PIN" htmlFor="ap-pin" error={error} required>
          <Input
            id="ap-pin"
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={pin}
            onChange={(e) => { setPin(e.target.value.replace(/\D/g, '')); setError('') }}
            onKeyDown={(e) => e.key === 'Enter' && pin.length >= 4 && confirm()}
          />
        </Field>
      </div>
    </Modal>
  )
}
