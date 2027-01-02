// Only the separate, browser-only deployment opts into sample accounts.
export function hmsDemoModeEnabled(setting = import.meta.env?.VITE_HMS_DEMO_MODE) {
  return setting === 'true'
}

export function hmsBackendAuthEnabled(setting) {
  return !hmsDemoModeEnabled(setting)
}

export function withDemoDoctor(hospital, setting) {
  if (!hmsDemoModeEnabled(setting) || hospital?.id !== 'hosp_demo' || hospital.doctorPolicy != null) return hospital
  return { ...hospital, doctorPolicy: { levels: { st_h_doctor: 'consultant', st_h_doctor_bassey: 'consultant' }, senior: [] } }
}
