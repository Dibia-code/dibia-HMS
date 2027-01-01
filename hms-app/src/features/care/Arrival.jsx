import { useEffect, useState } from 'react'
import { desk } from './desk'
import styles from './arrival.css?inline'

function useDesk(key, client, actor) {
  const [data, set] = useState(null),
    [error, fail] = useState('')
  useEffect(() => {
    let active = true
    async function update() {
      try {
        const value = await desk(key, null, client)
        if (active) set(value)
      } catch {
        if (active) fail('Local storage unavailable. Ask Reception for help.')
      }
    }
    update()
    const timer = setInterval(update, 5000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [key, client])
  async function action(op, code) {
    try {
      fail('')
      set(await desk(key, op, client, actor, code))
      return true
    } catch (e) {
      fail(e.message)
      return false
    }
  }
  return { data, error, action }
}
function Stock({ state, name }) {
  const { data, action } = state
  const [serial, scan] = useState('')
  if (!data) return null
  if (data.card)
    return (
      <p role="status">
        Card {data.card} assigned to {name}. No further registration needed.
      </p>
    )
  return (
    <div className="stock">
      <p>{data.available.length} sample cards left · Use the next blank card.</p>
      <label>
        Card serial
        <input
          placeholder="Scan or type serial"
          value={serial}
          onChange={(e) => scan(e.target.value.trim().toUpperCase())}
        />
      </label>
      <button type="button" disabled={!data.available.length} onClick={() => scan(data.available[0])}>
        Simulate scan
      </button>
      {serial && (
        <button
          className="primary"
          type="button"
          onClick={async () => {
            if (await action('issue', serial)) scan('')
          }}
        >
          Assign {serial} to {name}
        </button>
      )}
    </div>
  )
}
export function ClientArrival({ member }) {
  const key = member.example ? 'oji-demo' : 'hosp_demo'
  const state = useDesk(key, member.patientId, 'sample-client')
  const { data, error, action } = state
  const [phase, set] = useState('off')
  const pending = data?.requests.some((r) => r.client === member.patientId)
  return (
    <section className="arrival">
      <style>{styles}</style>
      <h2>At Reception</h2>
      <p>
        {member.facility} · {member.local || member.number}
      </p>
      {pending ? (
        <>
          <p role="status">
            Request sent. Wait for Reception to verify your identity. You are not in the queue yet.
          </p>
          <button onClick={() => action('cancel')}>Cancel request</button>
        </>
      ) : phase === 'near' ? (
        <>
          <h3>Are you here to see a doctor?</h3>
          <p>Share your arrival with {member.facility}? The request expires in 15 minutes.</p>
          <button
            className="primary"
            onClick={async () => {
              if (await action('request')) set('off')
            }}
          >
            Yes, tell Reception
          </button>
          <button onClick={() => set('off')}>Not today</button>
        </>
      ) : (
        <>
          <button className="primary" onClick={() => set('near')}>
            Check in for a visit
          </button>
          <details>
            <summary>Arrival reminders · TEST</summary>
            <p>Try a nearby reminder. This demo never reads your location.</p>
            <button onClick={() => set('near')}>Simulate arriving nearby</button>
          </details>
        </>
      )}
      <details>
        <summary>Physical card · {data?.card ? 'Active' : 'Not issued'}</summary>
        {data?.card ? (
          <>
            <p>{data.card} · If lost, block this card. Your Dibia number stays the same.</p>
            <button
              onClick={() => {
                if (window.confirm('Block this sample card permanently?')) action('report', data.card)
              }}
            >
              Block lost card
            </button>
          </>
        ) : (
          <p>Ask Reception for a ready-made card today. You can also keep using your digital card.</p>
        )}
      </details>
      {member.example && (
        <details className="testDesk">
          <summary>Try the Reception side · TEST</summary>
          <p role="status">
            Outpatient bill · {member.paid ? 'Paid ₦5,600 · TEST-OMC-0187' : '₦5,600 due'}
          </p>
          <p>Fictional desk · Same browser only</p>
          {pending ? (
            <p>Arrival requested by {member.name}. Verify identity at the desk.</p>
          ) : (
            <p>No pending arrival.</p>
          )}
          <Stock state={state} name={member.name} />
        </details>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  )
}
export function TrainingDesk({ patient, user, onSelect }) {
  const state = useDesk('hosp_demo', patient?.id, user.userId)
  if (
    user.hospitalId !== 'hosp_demo' ||
    (patient && (patient.hospitalId !== 'hosp_demo' || patient.identityPending))
  )
    return null
  const request = state.data?.requests.find((r) => r.client === 'pt_1')
  if (!patient && !request) return null
  return (
    <section className="arrival">
      <style>{styles}</style>
      {patient ? (
        <>
          <b>Issue a physical card · TEST</b>
          <Stock state={state} name={patient.fullName} />
          {request && patient.id === request.client && (
            <button type="button" onClick={() => state.action('review')}>
              Acknowledge verified arrival
            </button>
          )}
        </>
      ) : (
        <button type="button" onClick={onSelect}>
          Arrival request · Find Chinedu Okeke · TEST
        </button>
      )}
      {state.error && <p role="alert">{state.error}</p>}
    </section>
  )
}
