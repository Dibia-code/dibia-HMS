// Runtime boundaries for the HMS. A demo deployment is explicitly opted in
// with VITE_HMS_DEMO_ACCESS=true; the normal production deployment remains
// backend-authenticated when that flag is absent.
export function hmsDemoModeEnabled() {
  if (import.meta.env.VITE_HMS_DEMO_ACCESS === 'true') return true
  if (typeof window === 'undefined') return false
  const path = window.location.pathname
  const query = new URLSearchParams(window.location.search)
  return path === '/demohospital' || path.startsWith('/demohospital/') || query.get('demo') === '1'
}

export function hmsBackendAuthEnabled() {
  return !hmsDemoModeEnabled() && (import.meta.env.PROD || import.meta.env.VITE_HMS_BACKEND_AUTH === 'true')
}

