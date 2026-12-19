import { createContext, useEffect, useLayoutEffect, useRef, useState } from 'react'

// Who is reading the charts: doctors get the written summary first, nurses the chart and entry form.
export const ChartAudience = createContext('nurse')

// Measure the chart's real width so the grid fills the card and text stays a readable size.
export function useChartWidth() {
  const [width, setWidth] = useState(0)
  const ref = useRef(null)
  useLayoutEffect(() => {
    if (!ref.current) return
    const measure = () => setWidth(ref.current.clientWidth)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(ref.current)
    return () => watch.disconnect()
  }, [])
  return [ref, width]
}

// Full-screen chart view: Esc closes it, and the page behind does not scroll.
export function useFullScreen() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    if (!full) return
    const close = (event) => { if (event.key === 'Escape') setFull(false) }
    document.addEventListener('keydown', close)
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', close); document.body.style.overflow = '' }
  }, [full])
  return [full, setFull]
}

