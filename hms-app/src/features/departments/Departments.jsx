import {RequestsInbox} from '../doctor/TeamRequests'
import {taskAccess} from './taskAccess'
import {useDuties} from '@/components/shell/useDuties'
import {referralLink,directReferral} from '@/components/shell/duties'
import {Link} from 'react-router-dom'
import { ArchiveReader } from './ArchiveReader'
import { Signature } from './Signature'
import { usePageHeader } from '@/components/shell/usePageHeader'
import { DocumentPrint } from './PrintLetter'
import { Destination } from './Referrals'
import { queues, desks, titleFor, workSteps } from './desks'
import { useSearchParams } from 'react-router-dom'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { uuid } from '@/lib/id'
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
function Lookup({ field, entity }) {
  const repo = useRepo()
  const [value, change] = useState('')
  const { data } = useLiveQuery(() => repo.list(entity), [repo, entity])
  const list = (data || []).filter(
    (item) => !item.deleted && item.active !== false,
  )
  const identify = (item) =>
    entity === 'patients' ? item.id : item.authUserId || item.id
  const selected = list.find((item) => identify(item) === value)
  const hits =
    value.trim().length < 2 || selected
      ? []
      : list
          .filter((item) =>
            [item.name, item.fullName, item.dibiaId, identify(item)]
              .join(' ')
              .toLowerCase()
              .includes(value.trim().toLowerCase()),
          )
          .slice(0, 5)
  return (
    <>
      <input
        name={field}
        required
        autoComplete="off"
        placeholder="Search by name or enter ID"
        value={value}
        onChange={(e) => change(e.target.value)}
      />
      {selected && (
        <small>
          {selected.fullName || selected.name} ·{' '}
          {selected.dibiaId || selected.profession}
        </small>
      )}
      {hits.map((item) => (
        <button
          type="button"
          key={item.id}
          onClick={() => change(identify(item))}
        >
          {item.fullName || item.name} · {item.dibiaId || item.profession}{' '}
          {item.dob}
        </button>
      ))}
    </>
  )
}
function Fields({ fields }) {
  return Object.entries(fields).map(([k, t]) => (
    <label key={k}>
      {words(k)}
      {k === 'destination' && fields.indication ? (
        <Destination />
      ) : ['patient', 'mother', 'baby'].includes(k) ? (
        <Lookup entity="patients" field={k} />
      ) : ['staffId', 'replacement'].includes(k) ? (
        <Lookup entity="staff" field={k} />
      ) : Array.isArray(t) ? (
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
  const [copy, setCopy] = useState(null)
  useEffect(() => {
    if (!copy) return
    const timer = setTimeout(() => setCopy(null), 900000)
    const clear = () => setCopy(null)
    window.addEventListener('pagehide', clear)
    return () => {clearTimeout(timer); window.removeEventListener('pagehide', clear)}
  }, [copy])
  const mod = catalog[id],
    roles = roleList(mod)
  const [role, choose] = useState(()=>roles.find(r=>user.roles.includes(r))||roles[0]),
    [seat, switchSeat] = useState('A')
  const attendant = demo && user.roles?.includes('mortuary_attendant')
  const actor = attendant ? {roles:user.roles,id:user.userId,training:true} : demo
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
  const [mark,setMark]=useState(null)
  useEffect(()=>setMark(null),[ref,actor.id])
  const [lane, setLane] = useState(0)
  const groups = queues(id, state?.records || [])
  const visible = groups[lane].rows.filter((r) =>
    JSON.stringify([r.ref, r.data, r.status])
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  )
  const record = state?.records?.find((r) => r.ref === ref)
  const steps = workSteps(mod, record)
  function openRecord(value) {
    pick(value)
    if (window.innerWidth < 720)
      document
        .querySelector('.depts-grid article')
        ?.scrollIntoView({ block: 'start' })
  }
  async function load(body) {
    wait(true)
    warn('')
    try {
      let value
      if (demo) {
        if (attendant && id !== 28) throw Error("Mortuary access only")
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
          if (id===29 && body.op==='Sign document' && mark) updated.sampleMark=mark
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
        if (!demo) setCopy({archive, owner:user.userId})
        delete value.archive
      }
      set(value)
      if (body?.ref) {
        pick(body.ref)
        setLane(0)
        search('')
      }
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
          {id === 39 && !demo && copy && copy.owner === user.userId &&
            <ArchiveReader archive={copy.archive} hospital={user.hospitalId} close={()=>setCopy(null)} />}
          {demo && !attendant && (
            <details><summary>Demo options · change sample staff</summary><div className="seats">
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
            </div></details>
          )}
          <p>{mod.help}</p>
          {demo && id === 38 && <a href="/demo/rounds">Open practice</a>}
          <nav className="desk-queues" aria-label="Work queues">
            {groups.map((g, i) => (
              <button
                key={g.title}
                aria-pressed={lane === i}
                onClick={() => {
                  setLane(i)
                  search('')
                }}
              >
                <span>{g.title}</span>
                <strong>{g.rows.length}</strong>
              </button>
            ))}
          </nav>
          <div className="depts-grid">
            <aside>
              <button onClick={() => openRecord('')}>
                + New {desks[id][1].toLowerCase()}
              </button>
              <label>
                Find record
                <input value={query} onChange={(e) => search(e.target.value)} />
              </label>
              {!visible.length && (
                <p className="text-muted">
                  {query ? 'No matches in this queue.' : 'No records here yet.'}
                </p>
              )}
              {visible.map((r) => (
                <button
                  key={r.ref}
                  aria-pressed={ref === r.ref}
                  onClick={() => openRecord(r.ref)}
                >
                  <span>
                    {r.ref} · {r.status}
                  </span>
                  <small>{id === 28 ? r.data.identity : titleFor(r)}</small>
                  {id === 28 && r.data.holdActive && <strong>Release blocked · {r.data.hold} hold</strong>}
                </button>
              ))}
            </aside>
            <article>
              {!record && <h2>New {desks[id][1].toLowerCase()}</h2>}
              {record && (
                <>
                  <h2>
                    {record.ref} · {record.status}
                  </h2>
                  {id === 28 && record.data.holdActive && <p role="alert">{record.data.hold} hold active. Do not release.</p>}
                  {mod.summary && record.status !== 'released' && (
                    <p>{mod.summary(record.data, Date.now())}</p>
                  )}
                  {id === 29 && record.status === 'signed' && (
                    <DocumentPrint record={record} facility={user.hospitalName} training={demo || state.training}/>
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
              {steps.length > 0 && (
                <h3>{record ? 'Next actions' : 'Choose an action'}</h3>
              )}
              {record && !steps.length && <p>Workflow complete</p>}
              {steps.map((s) => (
                <details
                  open={id === 28 && !record ? true : undefined}
                  key={[s.title, ref, record?.version, actor.id].join(':')}
                >
                  <summary>{s.title}</summary>
                  {allowed(s, actor) ? (
                    <form onSubmit={(e) => submit(e, s.title)}>
                      {!record && (
                        <label>
                          {id === 28 ? 'Physical tag number' : 'Unique reference'}
                          <input
                            name="reference"
                            defaultValue={
                              id === 28 ? '' : id + '-' + uuid().slice(0, 8).toUpperCase()
                            }
                            required
                            maxLength={48}
                          />
                        </label>
                      )}
                      <Fields fields={s.fields} />
                      {demo && id===29 && s.title==='Sign document' && <Signature actor={actor.id} onChange={setMark}/>}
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
const groups = [
  ['Patient care', [30,31,37,27,29,28]],
  ['Staff and operations', [34,35,36,38]],
  ['Claims and records', [32,33,39]],
]
const tasks = {
  27:'Track blood units, issues and reactions',
  28:'Record intake, storage and release',
  29:'Prepare clinical letters and certificates',
  30:'Track imaging requests and reports',
  31:'Open intensive care and maternity charts',
  32:'Prepare and review insurance claims',
  33:'Prepare public health reports',
  34:'Plan shifts and record attendance',
  35:'Log equipment and supply activity',
  36:'Report an incident or follow up a complaint',
  37:'Complete a specialist assessment',
  38:'Request help and track support tickets',
  39:'Prepare an authorised facility archive',
}
export default function Departments({ mortuary = false }) {
  const { user } = useAuth(),
    { remote } = useSyncEngine()
  const [params, update] = useSearchParams()
  const {secondary}=useDuties()
  const selected = Number(params.get('desk'))
  const id = mortuary ? 28 : taskAccess(selected,user) ? selected : null
  const [search, setSearch] = useState('')
  usePageHeader({
    title: mortuary ? 'Mortuary' : id ? desks[id][0] : 'More tasks',
    subtitle: mortuary ? 'Reception · Storage · Post-mortem · Release' :
      id ? tasks[id] : 'Find a service, clinical form or administrative task.'
  }, [id,mortuary])
  const extra=secondary.filter(item=>item.to!=='mortuary')
  if(referralLink(user)&&!directReferral(user))extra.push({to:'referrals',label:'Assigned referrals'})
  const links=extra.filter(i=>i.label.toLowerCase().includes(search.trim().toLowerCase()))
  const matches = groups.map(([title,ids])=>[title,ids.filter(n=>taskAccess(n,user) &&
    [title,desks[n][0],catalog[n].name,tasks[n]].join(' ').toLowerCase().includes(search.trim().toLowerCase())
  )]).filter(([,ids])=>ids.length)
  return (
    <div className="departments">
      {!id && <>
        <label>Find a task
          <input type="search" value={search} onChange={e=>setSearch(e.target.value)}
            placeholder="Search your tasks" />
        </label>
         {links.length>0&&<section><h2>Other actions</h2><div className="task-list">{links.map(i=>
          <Link className="btn btn-quiet" key={i.to} to={`/${user.hospitalSlug}/${i.to}`}>{i.label}</Link>)}</div></section>}
        {!matches.length && !links.length && <p>No matching task. <button onClick={()=>setSearch('')}>Show all</button></p>}
        {matches.map(([title,ids])=><section key={title}>
          <h2>{title}</h2>
          <div className="task-list">{ids.map(n=>
            <button key={n} onClick={()=>update({desk:String(n)})}>
              <strong>{desks[n][0]}</strong><span>{tasks[n]}</span>
            </button>)}</div>
        </section>)}
      </>}
      {id && !mortuary && <button type="button" onClick={()=>update({})}>← All tasks</button>}
      {id===27 && demo && <RequestsInbox blood/>}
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
