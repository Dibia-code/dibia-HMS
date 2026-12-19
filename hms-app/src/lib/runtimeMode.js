// Only the separate, browser-only deployment opts into sample accounts.
export function hmsDemoModeEnabled(setting = import.meta.env?.VITE_HMS_DEMO_MODE) {
  return setting === 'true'
}

export function hmsBackendAuthEnabled(setting) {
  return !hmsDemoModeEnabled(setting)
}
