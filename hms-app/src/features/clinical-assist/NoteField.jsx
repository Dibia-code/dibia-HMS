import { useMemo, useRef, useState } from 'react'
import { Textarea } from '@/components'
import { suggestCompletion, learnedPhrases } from '@/lib/phraseAssist'
import { differentialsFor, icdLabel, searchIcd } from '@/lib/icd10'
import './assist.css'

// A clinical note box: grows as you type, offers to finish the phrase you started
// (Tab or the Accept button), and for diagnosis fields suggests ICD-10 diagnoses.
// The doctor can always ignore every suggestion and write in their own words.
export default function NoteField({ id, field, value = '', onChange, userId, complaint, icd = false, dictating = false, ...rest }) {
  const box = useRef(null)
  const [focused, setFocused] = useState(false)
  const [atEnd, setAtEnd] = useState(true)
  const [dismissed, setDismissed] = useState('')
  const learned = useMemo(() => (userId ? learnedPhrases(userId, field) : []), [userId, field])
  const completion = focused && atEnd && dismissed !== value ? suggestCompletion(value, field, learned) : null

  const lastLine = value.slice(value.lastIndexOf('\n') + 1).replace(/^(differential|differentials|working diagnosis|ddx)\s*:\s*/i, '')
  const matches = icd && focused && lastLine.trim().length >= 3 && !/ICD-10/.test(lastLine) ? searchIcd(lastLine, 5) : []
  const differentials = icd ? differentialsFor(complaint).filter((d) => !value.includes(d.code)) : []

  const trackCaret = (el) => setAtEnd(el.selectionStart === el.value.length && el.selectionEnd === el.value.length)
  const accept = () => {
    if (!completion) return
    onChange(value + completion)
    requestAnimationFrame(() => { const el = box.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length) } })
  }
  // Replace what is being typed on the last line with the chosen diagnosis.
  const pickMatch = (d) => {
    const start = value.lastIndexOf('\n') + 1
    const line = value.slice(start)
    const prefix = line.match(/^(differential|differentials|working diagnosis|ddx)\s*:\s*/i)?.[0] || ''
    onChange(value.slice(0, start) + prefix + icdLabel(d))
    box.current?.focus()
  }
  const addDifferential = (d) => {
    const text = value.trim()
    onChange(text ? `${text}\nDifferential: ${icdLabel(d)}` : icdLabel(d))
  }

  return <div className={`na-field${dictating ? ' is-dictating' : ''}`}>
    <Textarea ref={box} id={id} value={value} {...rest}
      onChange={(event) => { onChange(event.target.value); trackCaret(event.target) }}
      onFocus={(event) => { setFocused(true); trackCaret(event.target) }}
      onBlur={() => setFocused(false)}
      onKeyUp={(event) => trackCaret(event.currentTarget)}
      onClick={(event) => trackCaret(event.currentTarget)}
      onKeyDown={(event) => {
        if (event.key === 'Tab' && !event.shiftKey && completion) { event.preventDefault(); accept() }
        else if (event.key === 'Escape' && completion) setDismissed(value)
      }} />
    {completion && <div className="na-suggest" role="status">
      <span className="na-suggest-text"><span className="na-typed">{value.slice(-24).trimStart()}</span><span className="na-rest">{completion}</span></span>
      {/* onMouseDown keeps the cursor in the note while accepting */}
      <button type="button" className="na-accept" onMouseDown={(event) => { event.preventDefault(); accept() }}>Accept<kbd>Tab</kbd></button>
    </div>}
    {matches.length > 0 && <div className="na-icd" aria-label="ICD-10 matches">
      <span className="na-icd-label">ICD-10</span>
      {matches.map((d) => <button type="button" key={d.code} className="na-chip" onMouseDown={(event) => { event.preventDefault(); pickMatch(d) }}>
        {d.name}<span>{d.code}</span></button>)}
    </div>}
    {differentials.length > 0 && <div className="na-icd" aria-label="Possible diagnoses from the presenting complaint">
      <span className="na-icd-label">From the complaint</span>
      {differentials.map((d) => <button type="button" key={d.code} className="na-chip ghost" onClick={() => addDifferential(d)}>
        {d.name}<span>{d.code}</span></button>)}
    </div>}
  </div>
}
