import {PatientStation} from '../stations/Stations'
import {downloadCopy} from './download'
import { FollowUp, proposedSlot } from './FollowUp'
import { Brand } from './Brand'
import { Wallet, History } from './Wallet'
import { SampleDay } from './SampleDay'
import { example } from './example'
import { useEffect, useState, useRef } from 'react'
import { toQR } from 'toqr'
import { Icon } from '@/components/Icon'
import { useCareUpdates } from './useCareUpdates'
import { dailyGoals, nextStep, consoleLogin } from '../../../../backend/src/shared/care.js'
import { trainingClaim } from '../../../../backend/src/shared/careTraining.js'
import { findCare } from '../../../../phone-app/directory.ts'
import { readSample } from './training'
import careStyles from './care.css?inline'

const tabs = [
  ['Today', 'home'],
  ['My Health', 'activity'],
  ['Find Care', 'search'],
  ['Records', 'report'],
  ['Me', 'user'],
]
const platform = consoleLogin(import.meta.env.VITE_CARE_CONSOLE_ORIGIN)
function Action({ icon, children, ...props }) {
  return (
    <button type="button" {...props}>
      {icon && <Icon size={20} name={icon} />}
      {children}
    </button>
  )
}
function Card({ member, design, changeDesign }) {
  const [ticket, set] = useState(null)
  useEffect(() => {
    if (ticket) {
      const timer = setTimeout(() => set(null), 60000)
      return () => clearTimeout(timer)
    }
  }, [ticket])
  const pixels = ticket && toQR(ticket),
    size = Math.sqrt(pixels?.length)
  return (
    <Wallet member={member} design={design} changeDesign={changeDesign}>
      {ticket ? (
        <>
          <svg
            role="img"
            aria-label="Temporary training code"
            viewBox={[-4, -4, size + 8, size + 8].join(' ')}
            shapeRendering="crispEdges"
          >
            <rect x="-4" y="-4" width={size + 8} height={size + 8} fill="white" />
            {Array.from(pixels, (on, i) =>
              on ? <rect key={i} x={i % size} y={Math.floor(i / size)} width="1" height="1" /> : null,
            )}
          </svg>
          <p>Sample code • hides after a minute. No record access.</p>
          <Action onClick={() => set(null)}>Hide code</Action>
        </>
      ) : (
        <div className="stack">
          <Action icon="scan" className="primary" onClick={() => set('TEST-' + crypto.randomUUID())}>
            Show sample QR
          </Action>
        </div>
      )}
    </Wallet>
  )
}
function Directory() {
  const [query, set] = useState('')
  const rows = findCare(query, 'All')
  return (
    <>
      <h2>Find care in Lagos</h2>
      <p>Fictional listings • No confirmed beds or bookings. In an emergency, call 112 now.</p>
      <label>
        Area, service or facility
        <input placeholder="Try Yaba or malaria" value={query} onChange={(e) => set(e.target.value)} />
      </label>
      {rows.map(([type, name, area, address, hours, services]) => (
        <details key={name} className="row">
          <summary>
            <b>{name}</b> · {area}
          </summary>
          <p>
            {type} · {address} · {hours}
          </p>
          {services.map(([label, price]) => (
            <p key={label}>
              {label} · {price == null ? 'Ask facility' : '₦' + price.toLocaleString('en-NG')}
            </p>
          ))}
        </details>
      ))}
      {!rows.length && <p>No matches. Try another area or service.</p>}
    </>
  )
}
function Claim({ finish, back }) {
  const [code] = useState(() =>
    String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000)),
  )
  const [verify] = useState(() => trainingClaim(code))
  const [error, setError] = useState('')
  const [busy, wait] = useState(false)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])
  async function submit(e) {
    e.preventDefault()
    const values = new FormData(e.currentTarget)
    if (!verify(values.get('code'), values.get('dob')))
      return setError('Could not verify. Check both entries or go back for another code.')
    wait(true)
    try {
      const record = await readSample()
      if (alive.current) finish(record)
    } catch {
      setError('Record unavailable. Go back and start again.')
    }
  }
  return (
    <form className="stack" onSubmit={submit} autoComplete="off">
      <h2>Link your hospital record</h2>
      <p>Reception checks your identity first. Use the fictional details below to practise.</p>
      <div className="notice">
        TEST code <b>{code}</b> · 12 April 1988
        <br />
        No messages are sent.
      </div>
      <label>
        Reception code
        <input required name="code" pattern="[0-9]{6}" maxLength={6} inputMode="numeric" />
      </label>
      <label>
        Date of birth
        <input type="date" name="dob" required />
      </label>
      {error && <p role="alert">{error}</p>}
      <button disabled={busy} className="primary">
        Verify and review link
      </button>
      <Action onClick={back}>Cancel</Action>
    </form>
  )
}
export default function MyCare() {
  const [slot, setSlot] = useState(proposedSlot)
  const [design, changeDesign] = useState(0)
  const preview = new URLSearchParams(location.search).get('sample') === '1'
  const [taken, take] = useState(false),
    [confirmed, confirm] = useState(false)
  const [page, setPage] = useState(
      preview
        ? { card: 'card', records: 'Records' }[new URLSearchParams(location.search).get('screen')] ||
            'Today'
        : 'welcome',
    ),
    [member, setMember] = useState(preview ? example : null),
    [pending, review] = useState(null)
  useCareUpdates(page === 'welcome' && !member && !pending)
  const [goal, choose] = useState(preview ? 'Take a short walk' : ''),
    [done, mark] = useState(false),
    [online, connected] = useState(navigator.onLine)
  function go(p) {
    setPage(p)
    window.scrollTo(0, 0)
  }
  function clear() {
    changeDesign(0)
    take(false)
    setSlot(proposedSlot())
    confirm(false)
    setMember(null)
    review(null)
    choose('')
    mark(false)
    setPage('welcome')
  }
  useEffect(() => {
    document.title = 'My Care • Dibia training'
    function hide() {
      if (document.hidden) clear()
    }
    function network() {
      connected(navigator.onLine)
    }
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('pagehide', clear)
    window.addEventListener('online', network)
    window.addEventListener('offline', network)
    return () => {
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('pagehide', clear)
      window.removeEventListener('online', network)
      window.removeEventListener('offline', network)
    }
  }, [])
  useEffect(() => {
    if (member || pending) {
      const timer = setTimeout(clear, 300000)
      return () => clearTimeout(timer)
    }
  }, [member, pending])
  const [title, detail] =
    member?.step ||
    (goal
      ? [
          done ? 'Goal completed' : goal,
          done ? 'Take a moment to enjoy your progress.' : 'One small step for today.',
        ]
      : nextStep())
  const back = () => {
    review(null)
    go(member ? 'Today' : 'welcome')
  }
  const button = (p, label, icon, style) => (
    <Action icon={icon} className={style} onClick={() => go(p)}>
      {label}
    </Action>
  )
  const card = button('card', 'My Dibia Card', 'scan')
  const goals = (
    <>
      <h2>My daily goal</h2>
      <p>Choose one thing you’d like to do today.</p>
      {dailyGoals.map((g) => (
        <Action
          key={g}
          aria-pressed={goal === g}
          className={goal === g ? 'secondary' : ''}
          icon={goal === g ? 'check' : 'plus'}
          onClick={() => {
            choose(g)
            mark(false)
            go('Today')
          }}
        >
          {g}
        </Action>
      ))}
    </>
  )
  return (
    <main className="care">
      <style>{careStyles}</style>
      <header>
        <Brand />
        <small>Fictional demo</small>
        <a href="tel:112">
          <Icon name="phone" size={16} />
          Emergency · 112
        </a>
      </header>
      <PatientStation returning={()=>{setMember(example);go('Today')}} member={member} go={go} page={page}/>
      {!online && (
        <div role="status" className="notice">
          Offline • You’re viewing a local sample. No changes will be sent.
        </div>
      )}
      {page === 'welcome' ? (
        <div className="split">
          <div className="intro">
            <em>Welcome to Dibia</em>
            <h1>Take care of you, every day.</h1>
            <p>Keep your health card handy, follow your care team’s advice and build healthy habits.</p>
            <div className="stack">
              <Action
                className="primary"
                onClick={() => {
                  setMember(example)
                  choose('Take a short walk')
                  go('Today')
                }}
              >
                Explore my day
              </Action>
              {button('claim', 'I have a hospital code', 'scan', 'secondary')}
              {button('create', 'Create a personal account', 'userPlus', 'secondary')}
              {button('help', 'Get help at Reception', 'staff')}
            </div>
          </div>
          <div className="garden" />
        </div>
      ) : page === 'Today' && member?.example ? (
        <SampleDay slot={slot}
          paid={member.paid}
          card={card}
          go={go}
          goal={goal}
          done={done}
          mark={mark}
          taken={taken}
          toggle={() => take(!taken)}
          confirmed={confirmed}
          confirm={() => confirm(!confirmed)}
        />
      ) : page === 'Today' && member ? (
        <>
          <div className="line">
            <h1>Hello, {member.name.split(' ')[0]}</h1>
            {card}
          </div>
          <div className="hero">
            <em>Your next step</em>
            <h2>{title}</h2>
            <p>{detail}</p>
          </div>
          <div className="grid">
            <div className="tile">
              <em>Today</em>
              <h2>{goal || 'Start a healthy habit'}</h2>
              {goal ? (
                <Action
                  aria-pressed={done}
                  icon={done ? 'undo' : 'check'}
                  className="secondary"
                  onClick={() => mark(!done)}
                >
                  {done ? 'Completed · Undo' : 'Mark as done'}
                </Action>
              ) : (
                <p>Pick a small goal for today. You can change it any time.</p>
              )}
              {button('My Health', goal ? 'Change goal' : 'Choose a goal', 'activity')}
            </div>
            <div className="tile">
              <em>{member.facility || 'My care'}</em>
              {button(
                'Records',
                member.visits
                  ? member.visits.length +
                      ' visits · ' +
                      member.receipts.length +
                      (member.receipts.length === 1 ? ' receipt' : ' receipts')
                  : 'My records',
                'receipt',
              )}
              {button('Find Care', 'Find care nearby', 'search')}
              {button('Me', 'Account and privacy', 'user')}
            </div>
          </div>
        </>
      ) : (
        <section className="panel">
          <Action icon="chevronLeft" onClick={back}>
            Back
          </Action>
          {page === 'claim' && (
            <Claim
              finish={(r) => {
                review(r)
                go('confirm')
              }}
              back={back}
            />
          )}
          {page === 'confirm' && pending && (
            <div className="stack">
              <h2>Connect {pending.facility}?</h2>
              <p>
                Show visit updates, balances and receipts in My Care on this device. Nothing is shared
                with family.
              </p>
              <Action
                className="primary"
                onClick={() => {
                  setMember(pending)
                  review(null)
                  go('card')
                }}
              >
                Link my record
              </Action>
              <Action onClick={back}>Decline</Action>
            </div>
          )}
          {page === 'create' && (
            <form
              className="stack"
              autoComplete="off"
              onSubmit={(e) => {
                e.preventDefault()
                const name = new FormData(e.currentTarget).get('name').trim()
                if (name) {
                  setMember({ name, number: 'TEST-' + crypto.randomUUID().slice(0, 8).toUpperCase() })
                  go('card')
                }
              }}
            >
              <h2>Create a free personal account</h2>
              <p>
                Try the journey with a made-up name. This practice account disappears when you sign out.
              </p>
              <label>
                First name
                <input required name="name" pattern=".*\S.*" maxLength={40} defaultValue="Ada" />
              </label>
              <label>
                Contact method
                <select name="contact">
                  <option>Test email · ada@example.org</option>
                  <option>Test phone · +234 000 000 0000</option>
                </select>
              </label>
              <p>Contact verification is simulated.</p>
              <button className="primary">Verify sample contact and continue</button>
            </form>
          )}
          {page === 'card' && member && (
            <div className="stack">
              <Card member={member} design={design} changeDesign={changeDesign} />
              {button('Today', 'Go to Today', 'arrowRight', 'primary')}
            </div>
          )}
          {page === 'help' && (
            <div className="stack">
              <h2>At Reception</h2>
              <p>
                Ask staff to find your existing file first. If you share a phone, lost your SIM or have
                no phone, ask for an in-person identity check.
              </p>
              <p>You can receive care without signing up. In an emergency, seek help immediately.</p>
              {button('claim', 'Practise with a sample code', 'scan', 'primary')}
            </div>
          )}
          {member?.example && page === 'booking' && (
            <FollowUp slot={slot} confirmed={confirmed}
              save={next => { setSlot(next); confirm(true); go('Today') }}
              cancel={() => { setSlot(proposedSlot()); confirm(false); go('Today') }}
            />
          )}
          {page === 'Find Care' && <Directory />}
          {page === 'My Health' && <div className="tile">{goals}</div>}
          {member && page === 'Records' && <div className="tile">
            <button type="button" className="primary" onClick={() => downloadCopy(member)}>Download my summary</button>
            <p>Includes available visits and payment details as a JSON file. Clinical notes and scans are not included.</p>
          </div>}
          {member?.example && ['Records', 'Bills', 'Visit'].includes(page) && (
            <History slot={slot} key={page} openVisit={page === 'Visit'}
              onPay={() =>
                setMember((current) =>
                  current?.example && current.balance === 5600 && !current.paid
                    ? { ...current, balance: 0, paid: true }
                    : current,
                )
              }
              onConfirm={() => confirm(!confirmed)}
              member={member}
              confirmed={confirmed}
              billing={page === 'Bills'}
            />
          )}
          {page === 'Records' && !member?.example && (
            <>
              <h2>Visit history</h2>
              {member?.visits?.map((v, i) => (
                <p className="row" key={i}>
                  {new Date(v.date).toLocaleDateString('en-GB', { timeZone: 'Africa/Lagos' })} ·{' '}
                  {v.status === 'closed' ? 'Visit completed' : nextStep(v)[0]}
                </p>
              ))}
              {!member?.visits?.length && <p>No linked visits.</p>}
              <h2>Bills and receipts · TEST</h2>
              {!member?.example && member?.balance != null && (
                <p>Outstanding ₦{member.balance.toLocaleString('en-NG')}</p>
              )}
              {member?.receipts?.map((r) => (
                <p className="row" key={r.number}>
                  {r.number} · ₦{r.amount.toLocaleString('en-NG')}
                </p>
              ))}
              <p>
                This view shows visit dates and billing only. Ask your care team for your visit summary
                and released reports.
              </p>
            </>
          )}
          {page === 'Me' && (
            <div className="stack">
              <h2>{member?.name}</h2>
              {card}
              <p>
                A family contact has no automatic access. Sign out before handing back a shared phone.
              </p>
              {member?.facility && <Action onClick={clear}>Remove demo link and sign out</Action>}
            </div>
          )}
          {page === 'Work' && (
            <div className="stack">
              <h2>Work</h2>
              <a className="primary" href="/demo">
                Facility staff training
              </a>
              {platform ? (
                <a className="secondary" href={platform} referrerPolicy="no-referrer">
                  Super Admin sign-in
                </a>
              ) : (
                <p>Super Admin requires a configured Console and separate platform sign-in.</p>
              )}
            </div>
          )}
        </section>
      )}
      {member && (
        <nav aria-label="My care">
          {tabs.map(([p, icon]) => (
            <Action
              key={p}
              icon={icon}
              aria-current={p === page || (p === 'Records' && ['Bills', 'Visit'].includes(page)) ? 'page' : undefined}
              onClick={() => go(p)}
            >
              {p}
            </Action>
          ))}
        </nav>
      )}
      <footer>
        {member ? (
          <>
            <span>Locks after 5 minutes or on leaving this tab.</span>
            <Action icon="logout" onClick={clear}>
              Sign out
            </Action>
          </>
        ) : (
          <>
            {button('Find Care', 'Find care', 'search')}
            <Action
              icon="staff"
              onClick={() => {
                clear()
                go('Work')
              }}
            >
              Work
            </Action>
          </>
        )}
      </footer>
    </main>
  )
}
