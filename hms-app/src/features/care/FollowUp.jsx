import { useState } from 'react'
import { format } from './example'

const modes = {
  'In person': ['10:30 am', '2:00 pm'],
  Video: ['11:00 am', '3:30 pm'],
  Phone: ['9:00 am', '1:00 pm'],
}

export function proposedSlot() {
  return { mode: 'In person', day: 2, time: modes['In person'][0] }
}

export function slotLabel(slot) {
  return format(slot.day, { weekday: 'short', day: 'numeric', month: 'short' }) +
    ' · ' + slot.time + ' WAT · ' + slot.mode
}

function Options({ title, values, value, set, label = String }) {
  return (
    <fieldset>
      <legend>{title}</legend>
      {values.map(item => (
        <button key={item} aria-pressed={item === value} onClick={() => set(item)}>
          {label(item)}
        </button>
      ))}
    </fieldset>
  )
}

export function FollowUp({ slot, confirmed, save, cancel }) {
  const [draft, edit] = useState(slot)
  const [review, show] = useState(false)
  const [room, enter] = useState(false)
  const remote = draft.mode !== 'In person'
  const chooseMode = mode => edit({ ...draft, mode, time: modes[mode][0] })
  return (
    <section className="booking">
      <em>Oji Medical Centre · TEST</em>
      <h2>Follow-up with Dr Okafor</h2>
      {confirmed && <p>Booked · {slotLabel(slot)}</p>}
      {room ? (
        <>
          <h3>Video waiting room · TEST</h3>
          <p>Choose a private place. This preview uses no camera or microphone and connects to no doctor.</p>
          <button onClick={() => enter(false)}>Leave waiting room</button>
        </>
      ) : review ? (
        <>
          <h3>{confirmed ? 'Replace your booking?' : 'Check your appointment'}</h3>
          <p>{slotLabel(draft)}</p>
          <p>{remote ? 'Join from a private place.' : 'Check in at Reception in Aba.'} No extra follow-up fee in this demo.</p>
          <button className="primary" onClick={() => save(draft)}>
            {confirmed ? 'Save new appointment' : 'Confirm follow-up'}
          </button>
          <button onClick={() => show(false)}>Edit details</button>
        </>
      ) : (
        <>
          {confirmed && slot.mode === 'Video' &&
            <button className="primary" onClick={() => enter(true)}>Preview waiting room</button>}
          <Options title="How would you like to meet?" values={Object.keys(modes)}
            value={draft.mode} set={chooseMode} />
          {remote && <p>{draft.mode === 'Video' ? 'For a weak connection, choose Phone.' : 'A voice call without video.'} Your doctor may still recommend an in-person visit.</p>}
          <Options title="Choose a day" values={[2, 3, 5]} value={draft.day}
            set={day => edit({ ...draft, day })} label={day => format(day, { weekday: 'short', day: 'numeric', month: 'short' })} />
          <Options title="Time in Nigeria (WAT)" values={modes[draft.mode]} value={draft.time}
            set={time => edit({ ...draft, time })} />
          <p>20 minutes · No extra fee · Sample times</p>
          <button className="primary" onClick={() => show(true)}>Review appointment</button>
          {confirmed && <button onClick={cancel}>Cancel booking</button>}
        </>
      )}
    </section>
  )
}
