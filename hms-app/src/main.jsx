import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@/styles/index.css'
import { lazy, Suspense } from 'react'
const App = import.meta.env.VITE_HMS_DEMO_MODE === 'true' && location.pathname === '/demo/care'
  ? lazy(() => import('@/features/care/MyCare'))
  : lazy(() => import('@/App'))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Suspense fallback={null}><App /></Suspense>
  </StrictMode>,
)
