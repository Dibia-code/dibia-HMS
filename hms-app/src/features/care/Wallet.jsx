import { ClientArrival } from './Arrival'
import { CardPattern } from './CardPattern'
import { Brand } from './Brand'
import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { slotLabel } from './FollowUp'
import { Bill } from './SampleDay'
import styles from './wallet.css?inline'

const designs = ['Classic', 'Adire', 'Akwete', 'Embroidery', 'Tiv']
export function Wallet({ member, children, design, changeDesign }) {
  const [reveal, show] = useState(false)
  const initials = member.name
    .split(' ')
    .slice(0, 2)
    .map((s) => s[0])
    .join('')
  return (
    <div className="wallet">
      <style>{styles}</style>
      <div className="credential" data-design={design}>
        {design ? (
          <CardPattern design={design} />
        ) : (
          <svg className="waves" viewBox="0 0 420 240" aria-hidden="true" preserveAspectRatio="none">
            {Array.from({ length: 34 }, (_, i) => (
              <path
                key={i}
                d={`M${155 + i * 8} -10 C${-40 + i * 8} 160 ${550 - i * 5} 40 ${380 - i * 4} 270`}
                fill="none"
                stroke="#bfdcd4"
                strokeWidth=".7"
                opacity=".36"
              />
            ))}
          </svg>
        )}
        <div className="between">
          <Brand inverse />
          <small>HEALTH CARD · TEST</small>
        </div>
        <div className="who">
          <span>{initials}</span>
          <h2>{member.name}</h2>
        </div>
        <small>DIBIA NUMBER</small>
        <div className="between">
          <code>{reveal ? member.number : '•••• •••• ' + member.number.slice(-4)}</code>
          <button aria-pressed={reveal} onClick={() => show(!reveal)}>
            {reveal ? 'Hide' : 'Show'}
          </button>
        </div>
      </div>
      <div className="codeArea">{children}</div>
      <p>
        Show the code at Reception. Staff still need to check your identity. This sample cannot open a
        record.
      </p>
      <details className="designMenu">
        <summary>
          Card design <span>{designs[design]}</span>
        </summary>
        <p>Pick any style. Only you choose how your card looks. This demo resets when you sign out.</p>
        <div className="options">
          {designs.map((label, i) => (
            <button
              key={label}
              aria-pressed={i === design}
              onClick={() => {
                changeDesign(i)
                show(false)
              }}
            >
              <span data-design={i}>{i !== 0 && <CardPattern design={i} />}</span>
              {label}
            </button>
          ))}
        </div>
        <p aria-live="polite">
          {
            [
              'Original Dibia blue',
              'Inspired by Yoruba indigo resist dyeing',
              'Inspired by Igbo Akwete weaving',
              'Inspired by Hausa embroidered gowns',
              'Inspired by Tiv black and white weaving',
            ][design]
          }
        </p>
      </details>
      <h2>Linked facilities</h2>
      {member.facility ? (
        <details>
          <summary>{member.facility}</summary>
          <p>Hospital number</p>
          <b>{member.local || 'Ask Reception'}</b>
        </details>
      ) : (
        <p>No linked facilities yet.</p>
      )}
      {member.patientId && <ClientArrival member={member} />}
    </div>
  )
}
function Visit({ slot, visit, paid, previous, date, confirmed, onConfirm, select }) {
  return (
    <article className="letter">
      <em>Dr Okafor · {date}</em>
      <h2>What your doctor said</h2>
      <p>
        {previous
          ? 'We reviewed your blood pressure together. One reading can change during the day. A week of readings will help us see the pattern.'
          : 'Your malaria test was positive. We reviewed your blood pressure log. Your last reading was 122/78 mmHg.'}
      </p>
      {previous ? (
        <>
          <h2>Plan from this visit</h2>
          <p>
            Record your blood pressure each morning for a week. Bring the readings to your next visit.
          </p>
          <p className="reviewed">Reviewed with Dr Okafor today</p>
          <button className="visitAction" onClick={() => select('Receipts')}>
            View receipt · ₦3,500
          </button>
        </>
      ) : (
        <>
          <button className="billLink" onClick={() => select('Bills')}>
            {paid ? 'Paid · View receipt' : 'Review & pay · ₦5,600'} <Icon name="arrowRight" size={17} />
          </button>
          <details>
            <summary>Released lab report</summary>
            <b>{visit.results[0].name} · {visit.results[0].value}</b>
            <p>Oji Medical Centre laboratory · Reviewed by Dr Okafor</p>
          </details>
          <details>
            <summary>Medicines from this visit</summary>
            <p>Prescribed today</p>
            <ul>
              {visit.medicines.map(name => <li key={name}>{name}</li>)}
            </ul>
            <p>
              Collection hasn’t been confirmed. Check with the pharmacy and ask about any dose you’re
              unsure of.
            </p>
          </details>
          <details>
            <summary>At home & what to bring</summary>
            <p>
              Follow the instructions on the medicine labels. Bring your medicines and blood pressure log
              to the follow-up.
            </p>
          </details>
          <section className="returnVisit">
            <b aria-live="polite">{confirmed ? 'Follow-up confirmed' : 'Proposed follow-up'}</b>
            <p>
              {slotLabel(slot)}
              <br />
              Oji Medical Centre, Aba
            </p>
            <button className="visitAction" aria-pressed={confirmed} onClick={onConfirm}>
              {confirmed ? 'Undo confirmation' : 'Confirm appointment'}
            </button>
          </section>
        </>
      )}
    </article>
  )
}
function Checkout({ paid, onPay }) {
  const [review, setReview] = useState(false)
  if (paid) return <Receipt />
  return (
    <>
      <Bill paid={false} />
      {review ? (
        <section className="returnVisit">
          <b>Pay from your account</b>
          <p>Chinedu Okeke · Test bank account</p>
          <p>₦5,600 to Oji Medical Centre</p>
          <p>Simulation only. No money will move.</p>
          <button className="visitAction" onClick={onPay}>
            Confirm ₦5,600 · TEST
          </button>
          <button onClick={() => setReview(false)}>Cancel</button>
        </section>
      ) : (
        <button className="visitAction" onClick={() => setReview(true)}>
          Pay from my account · TEST
        </button>
      )}
    </>
  )
}
function Receipt() {
  return (
    <section className="letter">
      <b role="status">Paid · TEST receipt</b>
      <h2>₦5,600</h2>
      <p>Oji Medical Centre · Outpatient visit</p>
      <p>Test bank account · TEST-OMC-0187</p>
      <details>
        <summary>View charges</summary>
        <Bill paid />
      </details>
      <p>Reception can see your payment in this demo. No desk visit needed to show proof.</p>
    </section>
  )
}
const categories = { Visits: 'calendar', 'Lab results': 'lab', Medicines: 'pill', Bills: 'payment', Receipts: 'receipt' }

export function History({ slot, openVisit, member, onPay, billing, confirmed, onConfirm }) {
  const [tab, select] = useState(billing ? 'Bills' : 'Visits')
  const [index, choose] = useState(openVisit ? 0 : null)
  const date = (v) =>
    v.date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Africa/Lagos',
    })
  const isLab = tab === 'Lab results'
  const showVisit = (i) => {
    choose(i)
    select('Visits')
  }
  return (
    <div className="wallet records">
      <style>{styles}</style>
      <h2>My records</h2>
      <div className="recordTabs" role="group" aria-label="Record type">
        {Object.entries(categories).map(([t, icon]) => (
          <button key={t} aria-pressed={tab === t} onClick={() => {choose(null); select(t)}}>
            {icon === 'lab' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M13 3l8 8M14 4L3.8 14.2a4.24 4.24 0 0 0 6 6L20 10M8 10h11" />
              </svg>
            ) : <Icon name={icon} size={17} />}
            {t}
          </button>
        ))}
      </div>
      {tab === 'Visits' && index !== null ? (
        <>
          <button onClick={() => choose(null)}><Icon name="chevronLeft" size={16} />All visits</button>
          <Visit
            slot={slot} visit={member.visits[index]}
            paid={member.paid}
            previous={index === 1}
            date={date(member.visits[index])}
            confirmed={confirmed}
            onConfirm={onConfirm}
            select={select}
          />
        </>
      ) : ['Visits', 'Lab results', 'Medicines'].includes(tab) ? (
        <>
          <h3>{tab === 'Visits' ? 'Recent visits' : isLab ? 'Released results' : 'Prescription history'}</h3>
          {member.visits.map((v, i) => (
            <section className="recordGroup" key={i}>
              <div className="recordDate">{date(v)} · {member.facility}</div>
              {tab === 'Visits' ? (
                <button onClick={() => showVisit(i)}>
                  <span><b>{v.title}</b><small>Dr Okafor</small></span>
                  <Icon name="chevronRight" size={20} />
                </button>
              ) : (
                <>
                  {isLab ? v.results.map(result => (
                    <div className="recordLine" key={result.name}>
                      <b>{result.name}</b><strong>{result.value}</strong>
                    </div>
                  )) : v.medicines.map(name => (
                    <div className="recordLine" key={name}><Icon name="pill" size={19}/><b>{name}</b></div>
                  ))}
                  <button className="sourceVisit" onClick={() => showVisit(i)}>
                    {isLab ? 'Reviewed' : 'Prescribed'} by Dr Okafor
                    <Icon name="arrowRight" size={17}/>
                  </button>
                </>
              )}
            </section>
          ))}
        </>
      ) : tab === 'Bills' ? (
        <>
          <Checkout paid={member.paid} onPay={onPay} />
        </>
      ) : (
        <>
          <h2>Receipts</h2>
          {member.paid && <Receipt />}
          <div className="letter">
            <em>Paid · TEST</em>
            <h2>₦3,500</h2>
            <p>Oji Medical Centre · {date(member.visits[1])}</p>
            <p>Blood pressure review</p>
            <b>{member.receipts[0].number}</b>
          </div>
        </>
      )}
    </div>
  )
}
