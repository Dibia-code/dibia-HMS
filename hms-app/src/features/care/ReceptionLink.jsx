import { useState } from 'react'
import { useSyncEngine } from '@/data/RepositoryContext'

export default function ReceptionLink({ patientId }) {
  const { remote } = useSyncEngine()
  const [message, set] = useState(''),
    [busy, wait] = useState(false)
  if (!remote?.configured) return null
  async function submit(e) {
    e.preventDefault()
    const form = e.currentTarget
    const data = Object.fromEntries(new FormData(form))
    const guardian = data.kind === 'guardian'
    wait(true)
    try {
      const response = await remote.request(remote.baseUrl + '/care/reception', {
        method: 'POST',
        cache: 'no-store',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...data,
          patientId,
          verified: data.verified === 'yes',
          authorityVerified: guardian && data.authority === 'yes',
          withdraw: data.kind === 'withdraw',
          id: data.code,
        }),
      })
      if (!response.ok) throw Error()
      set(
        data.kind === 'withdraw'
          ? 'Link withdrawn.'
          : 'Check recorded. Ask the member to confirm in My Care.',
      )
      form.reset()
    } catch {
      set(
        'Could not confirm. Check the reference, permission and connection. Never retry against a different record.',
      )
    } finally {
      wait(false)
    }
  }
  return (
    <details>
      <summary>My Care · verify a link</summary>
      <form onSubmit={submit} autoComplete="off" className="stack">
        <label>
          Purpose
          <select name="kind">
            <option value="self">Own record</option>
            <option value="guardian">Guardian · visit status only</option>
            <option value="withdraw">Withdraw by link ID</option>
          </select>
        </label>
        <label>
          Pairing code or link ID
          <input name="code" required maxLength={36} />
        </label>
        <label>
          Verification evidence reference
          <input name="evidence" required maxLength={100} />
        </label>
        <label>
          <input type="checkbox" name="verified" value="yes" required /> I verified identity in person
          and matched the record.
        </label>
        <label>
          <input type="checkbox" name="authority" value="yes" /> I checked guardian authority and
          restrictions.
        </label>
        <label>
          Guardian expiry (up to 90 days)
          <input type="date" name="expires" />
        </label>
        <button type="submit" disabled={busy}>
          Record decision
        </button>
        <p role="status">{message}</p>
      </form>
    </details>
  )
}
