import Capacity from './Capacity'
import { usePageHeader } from '@/components/shell/usePageHeader'
import { DocumentPrint } from './PrintLetter'
import { useEffect, useState, useRef } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { useSyncEngine } from '@/data/RepositoryContext'
import { demo, documents, exchange, sampleLetter } from './referrals'
import { destination } from '../../../../backend/src/referrals/policy'
import './departments.css'

export function Destination() {
  const { remote } = useSyncEngine()
  const [routes, set] = useState([])
  useEffect(() => {
    exchange(remote, false)
      .then((data) => set(data.routes.filter((r) => r.direction === 'out')))
      .catch(() => set([]))
  }, [remote])
  return (
    <>
      <input
        name="destination"
        list="approved-routes"
        required
        placeholder="Select verified destination or type for paper only"
      />
      <datalist id="approved-routes">
        {routes.map((r) => (
          <option key={r.id} value={destination(r)} />
        ))}
      </datalist>
      <small>
        Only an exact directory match can be sent electronically. A typed name
        stays on paper.
      </small>
    </>
  )
}
export default function Referrals() {
  usePageHeader({ title: 'Facility referrals', subtitle: 'Authorised handoffs' })
  const { user } = useAuth()
  return (
    <Desk
      key={[user.userId, user.hospitalId, user.branchId, user.roles].join('/')}
      user={user}
    />
  )
}
function Desk({ user }) {
  const { remote } = useSyncEngine()
  const [inbox, switchSide] = useState(false)
  const [data, set] = useState(null)
  const [docs, list] = useState([])
  const [error, warn] = useState('')
  const [busy, wait] = useState(false)
  const sequence = useRef(0)
  const base = '/' + user.hospitalSlug + '/departments?desk=29'
  async function load(body) {
    const ticket = ++sequence.current
    wait(true)
    warn('')
    set(null)
    list([])
    try {
      const next = await exchange(remote, inbox, body)
      if (ticket !== sequence.current) return
      set(next)
      if (next.routes.some((r) => r.direction === 'out')) {
        const letters = demo
          ? documents()
          : (
              await (
                await remote.request(remote.baseUrl + '/departments/29', {
                  credentials: 'include',
                  cache: 'no-store',
                  signal: AbortSignal.timeout(15000),
                })
              ).json()
            ).records || []
        if (ticket === sequence.current)
          list(
            letters.filter(
              (d) =>
                d.status === 'signed' &&
                d.history[0].action === 'Draft referral' &&
                d.data.signedBy === (demo ? 'doctor-A' : user.userId),
            ),
          )
      }
    } catch (e) {
      if (ticket === sequence.current)
        warn(
          demo
            ? e.message
            : 'Unable to confirm. Refresh before retrying. Check the destination, code and permissions.',
        )
    } finally {
      if (ticket === sequence.current) wait(false)
    }
  }
  useEffect(() => {
    load()
    return () => {
      sequence.current++
    }
  }, [inbox])
  useEffect(() => {
    const clear = () => {
      sequence.current++
      set(null)
      list([])
      wait(false)
    }
    const hide = () => {
      if (document.hidden) clear()
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('offline', clear)
    const openRow = data?.letters.find((row) => row.id === data.opened?.id)
    const duration = openRow
      ? Math.max(
          0,
          Math.min(60000, new Date(openRow.expires).getTime() - Date.now()),
        )
      : 300000
    const timer = setTimeout(clear, duration)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('offline', clear)
    }
  }, [data])
  return (
    <div className="departments exchange">
      {demo && <details><summary>Receiving hospitals · beds and appointments</summary><Capacity/></details>}
      {(demo || data?.training) && (
        <p className="notice">
          Not yet clinically reviewed · Training only · Use fictional data
        </p>
      )}
      <p>
        A signed letter goes only to its verified destination. Give the handoff
        code to the patient in person. Never send codes through a shared chat.
      </p>
      <nav className="desk-queues">
        <button disabled={busy} onClick={() => load()}>
          Refresh referrals
        </button>
        {demo && (
          <button
            disabled={busy}
            onClick={() => {
              set(null)
              list([])
              switchSide(!inbox)
            }}
          >
            {inbox ? 'Return to sending clinic' : 'Switch to receiving lab'}
          </button>
        )}
        {demo && !inbox && (
          <button
            disabled={busy}
            onClick={() => {
              sampleLetter()
              load()
            }}
          >
            Prepare sample letter
          </button>
        )}
      </nav>
      {busy && <p role="status">Checking access…</p>}
      {error && <p role="alert">{error}</p>}
      {!busy && !data && <p>Refresh to check access again.</p>}
      {data?.routes.length === 0 && (
        <p>
          No approved connections for this account. Use the paper referral
          process.
        </p>
      )}
      {data?.routes.map((r) => {
        const out = r.direction === 'out'
        const rows = data.letters.filter((x) => x.route === r.id)
        const ready = docs.filter(
          (d) =>
            d.data.destination === destination(r) &&
            !rows.some((x) => x.ref === d.ref),
        )
        return (
          <section className="card" key={r.id}>
            <small>
              {out ? 'OUTBOX' : 'INBOX'} · {r.specialty.replaceAll('_', ' ')}
            </small>
            <h2>
              {r.source} → {r.target}
            </h2>
            {out && (
              <>
                <Link to={base}>
                  Draft or sign a referral in Clinical documents →
                </Link>
                {!ready.length && (
                  <p>No new signed letters for this destination.</p>
                )}
                {ready.map((d) => (
                  <form
                    key={d.ref}
                    onSubmit={(e) => {
                      e.preventDefault()
                      const form = new FormData(e.currentTarget)
                      load({
                        op: 'send',
                        route: r.id,
                        ref: d.ref,
                        evidence: form.get('evidence'),
                        consent: form.has('consent'),
                      })
                    }}
                  >
                    <h3>
                      {d.ref} · Check patient {d.data.patient}
                    </h3>
                    <Letter letter={d.data} />
                    <DocumentPrint record={d} facility={r.source} training={demo || data.training}/>
                    <label>
                      Consent record reference
                      <input
                        required
                        name="evidence"
                        pattern="[A-Za-z0-9_\-]{3,64}"
                        placeholder={demo ? 'TEST-01' : 'Consent reference'}
                      />
                    </label>
                    <label className="attest">
                      <input name="consent" required type="checkbox" />I
                      verified the patient and recorded permission for these
                      four fields to go to {r.target} for up to 72 hours.
                    </label>
                    <button>Send authorised referral</button>
                  </form>
                ))}
              </>
            )}
            {!rows.length && <p>No transfers yet</p>}
            {rows.map((row) => {
              const act = (op, fields = {}) =>
                load({ op, route: r.id, id: row.id, ...fields })
              return (
                <article key={row.id}>
                  <h3>
                    {row.ref || row.id.slice(0, 8)} · {row.status}
                  </h3>
                  <small>
                    Access ends{' '}
                    {new Date(row.expires).toLocaleString('en-GB', {
                      timeZone: 'Africa/Lagos',
                    })}{' '}
                    WAT
                  </small>
                  {row.handoff && (
                    <details>
                      <summary>Patient handoff code</summary>
                      <code>{row.handoff}</code>
                    </details>
                  )}
                  {!out && row.status === 'sent' && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault()
                        const f = new FormData(e.currentTarget)
                        act('accept', {
                          handoff: f.get('handoff'),
                          confirmed: f.has('confirmed'),
                        })
                      }}
                    >
                      <label>
                        Code presented by patient
                        <input autoComplete="off" required name="handoff" />
                      </label>
                      <label className="attest">
                        <input type="checkbox" name="confirmed" required />I
                        verified the patient against the original referral and
                        local registration.
                      </label>
                      <button>Accept referral</button>{' '}
                      <button type="button" onClick={() => act('decline')}>
                        Decline
                      </button>
                    </form>
                  )}
                  {out &&
                    ['sent', 'accepted', 'completed'].includes(row.status) && (
                      <button onClick={() => act('withdraw')}>
                        Withdraw access
                      </button>
                    )}
                  {!out && ['accepted', 'completed'].includes(row.status) && (
                    <>
                      <button onClick={() => act('view')}>View letter</button>
                      {data.opened?.id === row.id && data.opened.letter && (
                        <>
                          <Letter letter={data.opened.letter} />
                          {row.status === 'accepted' && (
                            <button onClick={() => act('complete')}>
                              Confirm handoff complete
                            </button>
                          )}
                        </>
                      )}
                    </>
                  )}
                </article>
              )
            })}
          </section>
        )
      })}
    </div>
  )
}
function Letter({ letter }) {
  return (
    <dl>
      {['indication', 'allergies', 'medicines', 'summary'].map((k) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{letter[k]}</dd>
        </div>
      ))}
    </dl>
  )
}
