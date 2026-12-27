import { CardPattern } from './CardPattern'
import { Brand } from './Brand'
import { useState } from 'react'
import { Icon } from '@/components/Icon'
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
          <Brand />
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
      {member.example && (
        <details>
          <summary>Physical card</summary>
          <p>Collection point</p>
          <b>Oji Medical Centre, Aba</b>
          <p>No card ordered. Ordering is unavailable in this demo.</p>
        </details>
      )}
    </div>
  )
}
function Visit({ previous }) {
  return (
    <article className="letter">
      <em>Shared by Dr Okafor</em>
      <h2>What we discussed</h2>
      <p>
        {previous
          ? 'We reviewed your blood pressure together. A single reading can change during the day. Please bring a week of home readings to your next visit.'
          : 'Your malaria test was positive. We also reviewed your home blood pressure readings. Your latest reading was 122/78 mmHg.'}
      </p>
      <h2>What to do next</h2>
      <p>
        {previous
          ? 'Record your blood pressure each morning and note the time.'
          : 'Follow the instructions on the medicine labels. Bring your medicines and blood pressure log to your follow-up.'}
      </p>
      {!previous && (
        <>
          <details>
            <summary>Released lab report</summary>
            <b>Malaria rapid test · Positive</b>
            <p>Oji Medical Centre laboratory · Reviewed by Dr Okafor</p>
          </details>
          <details>
            <summary>Medicines from this visit</summary>
            <p>Artemether–lumefantrine</p>
            <p>Paracetamol 500 mg</p>
            <p>Ask the pharmacist if you are unsure about your dose.</p>
          </details>
        </>
      )}
    </article>
  )
}
export function History({ member, billing, confirmed }) {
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
          <Visit previous={index === 1} />
          {index === 0 && (
            <p className="follow">
              Follow-up {confirmed ? 'confirmed' : 'proposed'} ·{' '}
              {date({ date: new Date(member.visits[0].date.getTime() + 172800000) })} at 10:30 am
            </p>
          )}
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
