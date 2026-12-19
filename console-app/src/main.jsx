import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import '@fontsource-variable/inter'
import '@/styles/index.css'

// The console is an always-online HQ tool — no service worker, no offline
// caching (contrast the hospital app). Just mount and go.
createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

if (import.meta.env.VITE_DIBIA_STAGING === 'true') {
  const marker = document.createElement('strong')
  marker.textContent = 'TEST CONSOLE · SAMPLE DATA IN THIS BROWSER'
  marker.style.cssText = 'position:fixed;bottom:0;right:0;z-index:99999;color:white;background:#782500;padding:5px 12px;font-size:11px;pointer-events:none'
  document.body.appendChild(marker)
}
