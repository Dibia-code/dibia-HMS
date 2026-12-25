import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@/styles/index.css'
import {lazy, Suspense} from 'react'
const personal = import.meta.env.VITE_HMS_DEMO_MODE === 'true' && location.pathname === '/demo/care'
const App = lazy(() => personal ? import('@/features/care/MyCare') : import('@/App'))

// Plain <textarea> fields (ward forms, settings) grow with their text as people type, like the shared Textarea.
document.addEventListener('input', (event) => {
  const el = event.target
  if (!(el instanceof HTMLTextAreaElement) || el.classList.contains('textarea-grow') || el.dataset.fixedHeight !== undefined) return
  const style = getComputedStyle(el)
  el.style.overflowY = 'hidden'
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight + parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)}px`
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={<p>Opening Dibia…</p>}><App /></Suspense>
  </StrictMode>,
)

if (import.meta.env.VITE_DIBIA_STAGING === 'true') {
  const marker = document.createElement('strong')
  marker.textContent = 'STAGING · FICTIONAL DATA · TEST PAYMENTS'
  marker.style.cssText = 'position:fixed;bottom:0;left:50%;transform:translateX(-50%);z-index:100000;background:#782500;color:white;padding:3px 10px;font-size:11px;white-space:nowrap;pointer-events:none'
  document.body.appendChild(marker)
}
