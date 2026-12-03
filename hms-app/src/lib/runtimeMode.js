export function hmsDemoModeEnabled() {
  if (typeof window === 'undefined') return false
  const path = window.location.pathname
  const query = new URLSearchParams(window.location.search)
  return path === '/demo' || path.startsWith('/demo/') || path === '/demohospital' || path.startsWith('/demohospital/') || query.get('demo') === '1'
}

export function hmsBackendAuthEnabled() {
  return !hmsDemoModeEnabled() && (import.meta.env.PROD || import.meta.env.VITE_HMS_BACKEND_AUTH === 'true')
}

