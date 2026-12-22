import { useState, useEffect } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useSyncEngine } from '@/data/RepositoryContext'
import { hmsDemoModeEnabled } from '@/lib/runtimeMode'
import { catalog } from '../../../../backend/src/departments/catalog'
import {
  transition,
  clinical,
  allowed,
  label,
} from '../../../../backend/src/departments/core'
import './departments.css'
const demo = hmsDemoModeEnabled()
const words = (s) =>
  s
    .replace(/[A-Z]/g, (x) => ' ' + x.toLowerCase())
    .replace(/^./, (x) => x.toUpperCase())
const roleList = (mod) => [...new Set(mod.steps.flatMap((s) => s.roles))]
function Fields({ fields }) {
  return Object.entries(fields).map(([k, t]) => (
    <label key={k}>
      {words(k)}
      {Array.isArray(t) ? (
        <select required name={k} defaultValue="">
          <option disabled value="">
            Choose…
          </option>
          {t.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      ) : t === 'note' ? (
        <textarea name={k} maxLength={1500} required />
      ) : (
        <input
          name={k}
          type={['number', 'date', 'time'].includes(t) ? t : 'text'}
          step={t === 'number' ? '0.01' : undefined}
          min={t === 'number' ? 0 : undefined}
          required
          maxLength={t === 'id' ? 100 : 1500}
        />
      )}
    </label>
  ))
}
function Workspace({ id, user, remote }) {
  const mod = catalog[id],
    roles = roleList(mod)
  const [role, choose] = useState(roles[0]),
    [seat, switchSeat] = useState('A')
  const actor = demo
    ? {
        roles: [role],
        id: role + '-' + seat,
        level: 'consultant',
        training: true,
      }
    : { id: user.userId, roles: user.roles || [] }
  const [state, set] = useState(null),
    [ref, pick] = useState(''),
    [busy, wait] = useState(false),
    [err, warn] = useState(''),
    [query, search] = useState('')
  const record = state?.records.find((r) => r.ref === ref)
  async function load(body) {
    wait(true)
    warn('')
    try {
      let value
      if (demo) {
        const key = 'dibia.demo.department.v1.' + id
        const records = JSON.parse(localStorage.getItem(key) || '[]')
        if (body) {
          const i = records.findIndex((r) => r.ref === body.ref)
          const updated = transition(
            mod,
            records[i],
            body,
            actor,
            Date.now(),
            records,
          )
          if (i < 0) records.push(updated)
          else records[i] = updated
          localStorage.setItem(key, JSON.stringify(records))
        }
        value = { training: true, enabled: true, canRead: true, records }
      } else {
        if (!remote.configured)
          throw Error('Reconnect and sign in to access this department.')
        const res = await remote.request(
          remote.baseUrl + '/departments/' + id,
          {
            method: body ? 'POST' : 'GET',
            credentials: 'include',
            cache: 'no-store',
            headers: { 'Content-Type': 'application/json' },
            body: body ? JSON.stringify(body) : undefined,
            signal: AbortSignal.timeout(15000),
          },
        )
        const data = await res.json()
        if (!res.ok) throw Error(data.message || 'Access unavailable.')
        value = data
      }
      if (body?.op === 'Download archive' && id === 39) {
        const archive = demo
          ? {
              fictional: true,
              scope: 'Browser department records only',
              records: Object.fromEntries(
                Object.keys(catalog).map((n) => [
                  n,
                  JSON.parse(
                    localStorage.getItem('dibia.demo.department.v1.' + n) ||
                      '[]',
                  ),
                ]),
              ),
            }
          : value.archive
        if (!archive) throw Error('No archive returned')
        const url = URL.createObjectURL(
          new Blob([JSON.stringify(archive)], { type: 'application/json' }),
        )
        const link = document.createElement('a')
        link.href = url
        link.download = demo
          ? 'Training-departments.json'
          : 'Hospital-export.json'
        link.click()
        setTimeout(() => URL.revokeObjectURL(url), 15000)
        delete value.archive
      }
      set(value)
      if (body?.ref) pick(body.ref)
    } catch (e) {
      warn(e.message || 'Unable to confirm changes. Refresh before retrying.')
      if (!body) set(null)
    } finally {
      wait(false)
    }
  }
  useEffect(() => {
    load()
  }, [])
  function submit(e, op) {
    e.preventDefault()
    const { reference, ...fields } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    load({
      op,
      fields,
      version: record?.version || 0,
      ref: record?.ref || reference?.trim().toUpperCase(),
    })
  }
  return (
    <>
      {state?.training && (
        <p className="notice">
          {label} · {demo ? 'Browser demo' : 'Staging'} · Fictional data only
        </p>
      )}
      {err && <p role="alert">{err}</p>}
      <button disabled={busy} onClick={() => load()}>
        Refresh
      </button>
      {state?.isAdmin && !state.training && clinical.includes(id) && (
        <details>
          <summary>
            Clinical review · {state.enabled ? 'enabled' : 'locked'}
          </summary>
          {state.enabled ? (
            <>
              <p>
                {state.review.name} · {state.review.role} · {state.review.date}{' '}
                · {state.review.decisions}
              </p>
              <button disabled={busy} onClick={() => load({ op: 'disable' })}>
                Disable department
              </button>
            </>
          ) : (
            <form onSubmit={(e) => submit(e, 'enable')}>
              <Fields
                fields={{
                  name: 'text',
                  role: 'text',
                  date: 'date',
                  decisions: 'note',
                  approved: ['Approved'],
                }}
              />
              <button disabled={busy}>Record approval and enable</button>
            </form>
          )}
        </details>
      )}
      {state && !state.enabled && <p>Locked pending clinical review.</p>}
      {state?.enabled && !state.canRead && (
        <p>Department staff access required.</p>
      )}
      {state?.enabled && state.canRead && (
        <>
          {demo && (
            <div className="seats">
              <label>
                Sample role
                <select value={role} onChange={(e) => choose(e.target.value)}>
                  {roles.map((r) => (
                    <option key={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label>
                Sample staff
                <select
                  value={seat}
                  onChange={(e) => switchSeat(e.target.value)}
                >
                  <option>A</option>
                  <option>B</option>
                </select>
              </label>
            </div>
          )}
          <p>{mod.help}</p>
          {demo && id === 38 && <a href="/demo/rounds">Open practice</a>}
          <div className="depts-grid">
            <aside>
              <button onClick={() => pick('')}>+ New record</button>
              <label>
                Find record
                <input value={query} onChange={(e) => search(e.target.value)} />
              </label>
              {state.records
                .filter((r) =>
                  JSON.stringify([r.ref, r.data, r.status])
                    .toLowerCase()
                    .includes(query.toLowerCase()),
                )
                .map((r) => (
                  <button
                    key={r.ref}
                    aria-pressed={ref === r.ref}
                    onClick={() => pick(r.ref)}
                  >
                    {r.ref} · {r.status}
                  </button>
                ))}
            </aside>
            <article>
              {record && (
                <>
                  <h2>
                    {record.ref} · {record.status}
                  </h2>
                  {mod.summary && record.status !== 'released' && (
                    <p>{mod.summary(record.data, Date.now())}</p>
                  )}
                  {id === 29 && record.status === 'signed' && (
                    <>
                      <p>
                        {record.history[0].action} · Clinical summary only · Not
                        a statutory certificate
                      </p>
                      <button onClick={() => window.print()}>
                        Print signed summary
                      </button>
                    </>
                  )}
                  <dl>
                    {Object.entries(record.data).map(([k, v]) => (
                      <div key={k}>
                        <dt>{words(k)}</dt>
                        <dd>
                          {typeof v === 'object'
                            ? JSON.stringify(v)
                            : String(v)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <details>
                    <summary>History · {record.history.length}</summary>
                    {record.history.map((h, i) => (
                      <p key={i}>
                        {new Date(h.at).toLocaleString('en-GB', {
                          timeZone: 'Africa/Lagos',
                        })}{' '}
                        WAT · {h.actor} · {h.action} ·{' '}
                        {Object.values(h.fields).join(' / ')}
                      </p>
                    ))}
                  </details>
                </>
              )}
              {mod.steps
                .filter((s) => s.from.includes(record?.status || 'new'))
                .map((s) => (
                  <details
                    key={[s.title, ref, record?.version, actor.id].join(':')}
                  >
                    <summary>{s.title}</summary>
                    {allowed(s, actor) ? (
                      <form onSubmit={(e) => submit(e, s.title)}>
                        {!record && (
                          <label>
                            Unique reference
                            <input name="reference" required maxLength={48} />
                          </label>
                        )}
                        <Fields fields={s.fields} />
                        <button disabled={busy}>{s.title}</button>
                      </form>
                    ) : (
                      <p>Requires {s.roles.join(' or ')}</p>
                    )}
                  </details>
                ))}
            </article>
          </div>
        </>
      )}
    </>
  )
}
export default function Departments() {
  const { user } = useAuth(),
    { remote } = useSyncEngine()
  const [id, choose] = useState(Number(Object.keys(catalog)[0]))
  return (
    <div className="departments">
      <h1>Department workspaces</h1>
      <label>
        Department
        <select value={id} onChange={(e) => choose(Number(e.target.value))}>
          {Object.entries(catalog).map(([key, m]) => (
            <option value={key} key={key}>
              {m.name}
            </option>
          ))}
        </select>
      </label>
      {catalog[id] && user && (
        <Workspace
          key={[id, user.userId, user.branchId].join(':')}
          id={id}
          user={user}
          remote={remote}
        />
      )}
    </div>
  )
}
