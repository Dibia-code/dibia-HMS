import { Icon } from '@/components/Icon'
import css from './day.css?inline'

const date = (offset = 0) => new Date(Date.now() + 86400000 * offset)
const format = (offset, options) =>
  date(offset).toLocaleDateString('en-GB', { ...options, timeZone: 'Africa/Lagos' })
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
            <g key={k} stroke={k ? '#8876c9' : '#32285d'}>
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
export function Schedule({ taken, toggle, confirmed, confirm }) {
  return (
    <section className="schedule">
      <h2>Today’s check-in</h2>
      <button className="event" aria-pressed={taken} onClick={toggle}>
        <span className={'tick ' + (taken ? 'checked' : '')}>{taken ? '✓' : ''}</span>
        <span>
          <b>Amlodipine · 5 mg</b>
          <small>8:00 am · {taken ? 'Marked as taken' : 'Morning medicine'}</small>
        </span>
        <strong>{taken ? 'Undo' : 'Taken?'}</strong>
      </button>
      <div className="event">
        <span className="tick checked">✓</span>
        <span>
          <b>Blood pressure recorded</b>
          <small>7:15 am · 122/78 mmHg</small>
        </span>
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
  return (
    <div className="journal">
      <style>{css}</style>
      <div className="pair greeting">
        <div>
          <em>{format(0, { weekday: 'long', day: 'numeric', month: 'long' })}</em>
          <h1>Hello, Chinedu</h1>
        </div>
        {card}
      </div>
      <section className="invoice">
        <div>
          <span>Oji Medical Centre · Outpatient visit</span>
          <h2>
            ₦5,600 <small>to pay</small>
          </h2>
          <p>Visit the cashier before you leave.</p>
        </div>
        <button onClick={() => go('Records')}>
          View bill <Icon name="arrowRight" size={18} />
        </button>
      </section>
      <div className="spread">
        <Schedule {...state} />
        <div>
          <Pressure />
          <div className="habit">
            <span>
              <b>{goal}</b>
              <small>{done ? 'Done today' : 'Daily goal'}</small>
            </span>
            <button onClick={() => mark(!done)}>{done ? 'Undo' : 'Mark done'}</button>
          </div>
          <button className="adjust" onClick={() => go('My Health')}>
            Change goal
          </button>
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
