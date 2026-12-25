import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Icon } from '@/components'
import { appendDictation, parseUtterance } from '@/lib/scribe'
import './assist.css'

const speechApi = () => (typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null)

// Hands-free dictation for theatre, ward rounds and clerking. Start it once (a tap, F9 or a
// foot pedal mapped to F9) and keep talking: say a section name to move ("Findings…",
// "Post-op orders…"), "scratch that" to undo, "stop dictation" to finish.
export function ScribeButton({ fields, values, onChange, onActiveChange, label = 'Dictate' }) {
  const [on, setOn] = useState(false)
  const [active, setActive] = useState(fields[0]?.key)
  const [interim, setInterim] = useState('')
  const [last, setLast] = useState(null)
  const [error, setError] = useState('')
  const [level, setLevel] = useState(0)
  const [onDevice, setOnDevice] = useState(false)
  const rec = useRef(null)
  const wanted = useRef(false)
  const values$ = useRef(values)
  const active$ = useRef(active)
  const history = useRef([])
  const audio = useRef(null)
  values$.current = values
  active$.current = active

  const moveTo = useCallback((key) => { setActive(key); active$.current = key; onActiveChange?.(key) }, [onActiveChange])

  const stopMeter = () => {
    const a = audio.current
    audio.current = null
    if (!a) return
    cancelAnimationFrame(a.frame)
    a.stream.getTracks().forEach((t) => t.stop())
    a.context.close().catch(() => {})
    setLevel(0)
  }
  const stop = useCallback(() => {
    wanted.current = false
    try { rec.current?.stop() } catch { /* already stopped */ }
    rec.current = null
    stopMeter()
    setOn(false)
    setInterim('')
    onActiveChange?.(null)
  }, [onActiveChange])

  const handle = useCallback((transcript) => {
    for (const action of parseUtterance(transcript, fields, active$.current)) {
      if (action.type === 'section') moveTo(action.key)
      else if (action.type === 'text') {
        const before = values$.current[action.key] || ''
        const after = appendDictation(before, action.text)
        history.current.push({ key: action.key, before })
        values$.current = { ...values$.current, [action.key]: after }
        onChange(action.key, after)
        setLast({ key: action.key, text: action.text })
      } else if (action.command === 'undo') {
        const step = history.current.pop()
        if (step) { values$.current = { ...values$.current, [step.key]: step.before }; onChange(step.key, step.before); setLast({ key: step.key, text: 'Removed the last phrase' }) }
      } else stop()
    }
  }, [fields, moveTo, onChange, stop])

  const start = useCallback(async () => {
    setError('')
    if (wanted.current) return
    const Recognition = speechApi()
    if (!Recognition) { setError('Voice dictation needs Chrome or Edge on this device.'); setOn(true); return }
    const r = new Recognition()
    r.continuous = true
    r.interimResults = true
    r.lang = 'en-NG'
    // Newer Chrome can turn speech into text on the device, so audio never leaves it.
    if ('processLocally' in r) { try { r.processLocally = true; setOnDevice(true) } catch { setOnDevice(false) } }
    if (r.processLocally !== true) {
      setError('On-device dictation unavailable. Type the note instead.')
      setOn(true)
      return
    }
    r.onresult = (event) => {
      if (!wanted.current || rec.current !== r) return
      let pending = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i]
        if (result.isFinal) handle(result[0].transcript)
        else pending += result[0].transcript
      }
      setInterim(pending)
    }
    r.onerror = (event) => {
      if (rec.current !== r || !wanted.current) return
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') { setError('The microphone is blocked. Allow it for this site, then tap the microphone again.'); wanted.current = false }
      else if (event.error === 'language-not-supported' && r.lang === 'en-NG') {r.lang='en-GB';return}
      else if (event.error === 'no-speech') return
      else setError('Local recognition interrupted. Check the language pack and microphone, then retry.')
      wanted.current=false
      stopMeter()
      onActiveChange?.(null)
    }
    r.onend = () => {
      if (rec.current!==r || !wanted.current) return
      try { r.start() } catch {
        wanted.current=false
        stopMeter()
        onActiveChange?.(null)
        setError('Listening stopped. Close and resume when ready.')
      }
    }
    rec.current = r
    wanted.current = true
    try { r.start() } catch (err) { wanted.current=false; setError(err.message);setOn(true);return }
    setOn(true)
    onActiveChange?.(active$.current)
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!wanted.current) { stream.getTracks().forEach((t) => t.stop()); return }
      const context = new AudioContext()
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      context.createMediaStreamSource(stream).connect(analyser)
      const data = new Uint8Array(analyser.frequencyBinCount)
      const tick = () => {
        analyser.getByteFrequencyData(data)
        setLevel(Math.min(1, data.reduce((s, v) => s + v, 0) / data.length / 90))
        if (audio.current) audio.current.frame = requestAnimationFrame(tick)
      }
      audio.current = { stream, context, frame: requestAnimationFrame(tick) }
    } catch { /* the level meter is optional */ }
  }, [handle, onActiveChange])

  // F9 (or a foot pedal set to send F9) starts and stops dictation without touching the screen.
  useEffect(() => {
    const key = (event) => { if (event.key === 'F9' && !event.repeat) { event.preventDefault(); if (wanted.current) stop(); else start() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [start, stop])
  useEffect(() => () => { wanted.current = false; try { rec.current?.stop() } catch { /* gone */ } stopMeter() }, [])

  useEffect(()=>{
    const hide=()=>{if(document.hidden && wanted.current) stop()}
    document.addEventListener('visibilitychange',hide)
    return ()=>document.removeEventListener('visibilitychange',hide)
  },[stop])
  const activeLabel = fields.find((f) => f.key === active)?.label
  const bars = [0.55, 0.85, 1, 0.75, 0.5]

  return <>
    <button type="button" className={`sc-trigger${on ? ' on' : ''}`} aria-pressed={on} onClick={() => (on ? stop() : start())}>
      <Icon name="mic" size={17} />{on ? (error ? 'Close' : 'Dictating') : label}<kbd>F9</kbd>
    </button>
    {on && createPortal(<div className="sc-dock" role="region" aria-label="Voice dictation">
      <button type="button" className="sc-mic" onClick={stop} aria-label="Stop dictation" style={{ '--level': level }}>
        <span className="sc-ring" aria-hidden="true" />
        <Icon name="mic" size={22} />
      </button>
      <div className="sc-body">
        <div className="sc-status">
          <span className="sc-live" aria-hidden="true">{bars.map((b, i) => <i key={i} style={{ transform: `scaleY(${0.25 + level * b})` }} />)}</span>
          {error ? <span className="sc-error">{error}</span> : <>Listening · writing to <strong>{activeLabel}</strong></>}
        </div>
        <p className="sc-text" aria-live="polite">{interim || (last ? <><span className="sc-where">{fields.find((f) => f.key === last.key)?.label}</span>{last.text}</> : 'Speak naturally. Say a section name to move to it.')}</p>
        <div className="sc-sections" role="tablist" aria-label="Section to write to">
          {fields.map((f) => <button key={f.key} type="button" role="tab" aria-selected={f.key === active} className={f.key === active ? 'on' : ''} onClick={() => moveTo(f.key)}>{f.label}</button>)}
        </div>
        <div className="sc-hint">Say <q>scratch that</q> to undo, <q>new line</q>, <q>stop dictation</q> to finish · F9 starts and stops
          · {onDevice ? 'Speech is turned into text on this device' : 'Your browser\'s speech service turns speech into text'}</div>
      </div>
      <div className="sc-tools">
        {!error && <button type="button" className="sc-tool" onClick={stop}>Pause</button>}
        <button type="button" className="sc-tool" disabled={!history.current.length} onClick={() => handle('scratch that')} aria-label="Undo last phrase"><Icon name="undo" size={18} /></button>
        <button type="button" className="sc-tool" onClick={stop} aria-label="Close dictation"><Icon name="x" size={18} /></button>
      </div>
    </div>, document.body)}
  </>
}
