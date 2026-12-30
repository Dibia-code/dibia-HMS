import { useState } from 'react'
import walk from './morning.webp?inline'
import { Icon } from '@/components/Icon'
import css from './day.css?inline'

import { format } from './example'
const readings = [
  [128, 81],
  [124, 82],
  [129, 80],
  [126, 78],
  [121, 76],
  [125, 79],
  [122, 78],
]
export function Pressure() {
  return (
    <section className="pressure">
      <div className="caption">
        <Icon name="activity" size={18} /> Blood pressure
      </div>
      <div className="measure">
        122/78 <span>mmHg</span>
      </div>
      <p>Last recorded today at 7:15 am</p>
      <svg viewBox="0 0 308 104" role="img" aria-label="Seven days of blood pressure readings">
        {[23, 52, 81].map((y) => (
          <path key={y} d={`M10 ${y}H298`} stroke="#cbc9da" strokeDasharray="3 4" />
        ))}
        {[0, 1].map((k) => {
          const pts = readings.map((r, i) => [10 + i * 48, (140 - r[k]) * 1.4])
          return (
            <g key={k} stroke={k ? '#d37949' : '#245db6'}>
              <polyline points={pts.join(' ')} fill="none" strokeWidth="2.6" strokeLinejoin="round" />
              {pts.map(([x, y]) => (
                <circle key={x} cx={x} cy={y} r="3.4" strokeWidth="2" fill="#fff" />
              ))}
            </g>
          )
        })}
      </svg>
      <div className="days">
        {readings.map((_, i) => (
          <span key={i}>{format(i - 6, { weekday: 'short' })}</span>
        ))}
      </div>
      <details>
        <summary>View readings</summary>
        {readings.map(([s, d], i) => (
          <div key={i} className="pair">
            {format(i - 6, { day: 'numeric', month: 'short' })}
            <b>
              {s}/{d} mmHg
            </b>
          </div>
        ))}
      </details>
    </section>
  )
}
export function Schedule({ taken, toggle, confirmed, confirm, go, goal, done, mark }) {
  return (
    <section className="schedule">
      <h2>Your day</h2>
      <button className="event" aria-pressed={taken} onClick={toggle}>
        <span className={'tick ' + (taken ? 'checked' : '')}>{taken ? '✓' : ''}</span>
        <span>
          <b>Amlodipine, 5 mg</b>
          <small>8:00 am · {taken ? 'Marked as taken' : 'Morning medicine'}</small>
        </span>
        <strong>{taken ? 'Undo' : 'Mark taken'}</strong>
      </button>
      <div className="event invoice">
        <Icon name="receipt" size={23} />
        <span>
          <b>₦5,600 due at the cashier</b>
          <small>Oji Medical Centre · Outpatient visit</small>
        </span>
        <button onClick={() => go('Bills')}>View bill</button>
      </div>
      <div className="event">
        <button
          className={'tick ' + (done ? 'checked' : '')}
          aria-label="Complete daily goal"
          aria-pressed={done}
          onClick={() => mark(!done)}
        >
          {done ? '✓' : ''}
        </button>
        <span>
          <b>{goal}</b>
          <small>{done ? 'Completed today' : 'Daily goal'}</small>
        </span>
        <button onClick={() => go('My Health')}>Edit goal</button>
      </div>
      <h2>Next appointment</h2>
      <div className="event">
        <div className="calendar">
          {format(2, { month: 'short' })}
          <b>{format(2, { day: 'numeric' })}</b>
        </div>
        <span>
          <b>Follow-up with Dr Okafor</b>
          <small>{format(2, { weekday: 'long' })} · 10:30 am</small>
          <small>Oji Medical Centre, Aba</small>
        </span>
      </div>
      <button className="confirm" aria-pressed={confirmed} onClick={confirm}>
        {confirmed ? 'Confirmed · Undo' : 'Confirm appointment'}
      </button>
    </section>
  )
}
export function SampleDay({ card, go, goal, done, mark, ...state }) {
  const [art, setArt] = useState(true)
  const count = Number(state.taken) + Number(done) + 1
  return (
    <div className="journal">
      <style>{css}</style>
      <section className={'morning ' + (art ? 'painted' : 'plain')}>
        {art && <img src={walk} alt="" />}
        <div>
          <em>{format(0, { weekday: 'long', day: 'numeric', month: 'long' })}</em>
          <h1>Hello, Chinedu</h1>
          <p aria-live="polite">
            {!state.taken
              ? 'Have you taken your morning medicine?'
              : !done
                ? 'Next on your list · ' + goal
                : !state.confirmed
                  ? 'Please confirm your follow-up below.'
                  : 'Your daily check-ins are complete.'}
          </p>
          {card}
        </div>
        <button className="switchArt" aria-pressed={art} onClick={() => setArt(!art)}>
          {art ? 'Hide artwork' : 'Show artwork'}
        </button>
      </section>
      <button className="visitLink" onClick={() => go('Records')}>
        <Icon name="report" size={24} />
        <span>
          <b>My visit today</b>
          <small>Dr Okafor’s advice, test result and next steps</small>
        </span>
        <Icon name="arrowRight" size={20} />
      </button>
      <div className="spread">
        <Schedule {...state} go={go} goal={goal} done={done} mark={mark} />
        <div>
          <Pressure />
          <div className="progress">
            <b>Daily check-ins</b>
            <span>{count} of 3</span>
            <progress value={count} max="3" aria-label="Check-ins completed" />
            <p>
              Blood pressure logged{state.taken ? ' · Medicine taken' : ''}
              {done ? ' · Goal met' : ''}
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
export function Bill() {
  return (
    <div className="journal">
      <style>{css}</style>
      <h2>Outpatient bill · TEST</h2>
      <p>Oji Medical Centre, Aba</p>
      {[
        ['Registration', 500],
        ['Consultation', 3000],
        ['Artemether–lumefantrine', 1200],
        ['Paracetamol · 10 × ₦90', 900],
        ['Balance due', 5600],
      ].map(([item, price]) => (
        <div className="pair charge" key={item}>
          {item}
          <b>₦{price.toLocaleString('en-NG')}</b>
        </div>
      ))}
    </div>
  )
}
