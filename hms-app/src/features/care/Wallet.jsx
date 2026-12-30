import { ClientArrival } from './Arrival'
import { CardPattern } from './CardPattern'
import { Brand } from './Brand'
import { useState } from 'react'
import { Icon } from '@/components/Icon'
import { exampleReturnDate } from './example'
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
function Visit({ previous, date, confirmed, onConfirm, select }) {
  return (
    <article className="letter">
      <em>Dr Okafor · {date}</em>
      <h2>What my doctor said</h2>
      <p>
        {previous
          ? 'We reviewed your blood pressure together. One reading can change during the day. A week of readings will help us see the pattern.'
          : 'Your rapid test showed malaria. We also looked at your home blood pressure readings together. Your latest reading was 122/78 mmHg.'}
      </p>
      {previous ? (
        <>
          <h2>My plan at the time</h2>
          <p>
            Record my blood pressure each morning for a week and bring the readings to my next visit.
          </p>
          <p className="reviewed">Reviewed with Dr Okafor today</p>
          <button className="visitAction" onClick={() => select('Receipts')}>
            View my receipt · ₦3,500
          </button>
        </>
      ) : (
        <>
          <h2>Before I leave</h2>
          <p>My bill is ready at the cashier. I can check the charges here.</p>
          <button className="visitAction" onClick={() => select('Bills')}>
            View my bill · ₦5,600
          </button>
          <details>
            <summary>Released lab report</summary>
            <b>Malaria rapid test · Positive</b>
            <p>Oji Medical Centre laboratory · Reviewed by Dr Okafor</p>
          </details>
          <details>
            <summary>Medicines from this visit</summary>
            <p>Prescribed today</p>
            <ul>
              <li>Artemether–lumefantrine</li>
              <li>Paracetamol 500 mg</li>
            </ul>
            <p>
              Collection hasn’t been confirmed. Check with the pharmacy and ask about any dose you’re
              unsure of.
            </p>
          </details>
          <h2>At home</h2>
          <p>
            Follow the instructions on the medicine labels. Bring your medicines and blood pressure log
            to the follow-up.
          </p>
          <section className="returnVisit">
            <b aria-live="polite">{confirmed ? 'Follow-up confirmed' : 'Proposed follow-up'}</b>
            <p>
              {exampleReturnDate()} · 10:30 am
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
export function History({ member, billing, confirmed, onConfirm }) {
  const [tab, select] = useState(billing ? 'Bills' : 'Visits')
  const [index, choose] = useState(0)
  const date = (v) =>
    v.date.toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Africa/Lagos',
    })
  return (
    <div className="wallet">
      <style>{styles}</style>
      <div className="segments">
        {['Visits', 'Bills', 'Receipts'].map((t) => (
          <button key={t} aria-pressed={tab === t} onClick={() => select(t)}>
            {t}
          </button>
        ))}
      </div>
      {tab === 'Visits' ? (
        <>
          <h2>Visit history</h2>
          {member.visits.map((v, i) => (
            <button key={i} className="visit" aria-pressed={index === i} onClick={() => choose(i)}>
              <span>
                <b>{i ? 'Blood pressure review' : 'Outpatient visit'}</b>
                <small>{date(v)} · Oji Medical Centre</small>
              </span>
              <Icon name={index === i ? 'check' : 'arrowRight'} size={18} />
            </button>
          ))}
          <Visit
            key={index}
            previous={index === 1}
            date={date(member.visits[index])}
            confirmed={confirmed}
            onConfirm={onConfirm}
            select={select}
          />
        </>
      ) : tab === 'Bills' ? (
        <>
          <Bill />
          <p>Payment is pending at the cashier.</p>
        </>
      ) : (
        <>
          <h2>Receipts</h2>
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
