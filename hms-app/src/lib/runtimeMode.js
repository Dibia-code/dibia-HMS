// Runtime boundaries for the HMS. A demo deployment is explicitly opted in
// with VITE_HMS_DEMO_ACCESS=true; the normal production deployment remains
// backend-authenticated when that flag is absent.
export function hmsDemoModeEnabled() {
  return import.meta.env.VITE_HMS_DEMO_ACCESS === 'true'
}

export function hmsBackendAuthEnabled() {
  return !hmsDemoModeEnabled() && (import.meta.env.PROD || import.meta.env.VITE_HMS_BACKEND_AUTH === 'true')
}
