export const DEMO_ROLES = [
  { id: 'st_h_admin', label: 'Hospital Admin', email: 'admin@demohospital.ng', note: 'Set up the hospital, manage staff and review operations', route: 'dashboard' },
  { id:'st_h_gm', label:'General Manager', email:'manager@demohospital.ng', note:'Review daily operations across all branches', route:'dashboard' },
  { id: 'st_h_recep', label: 'Receptionist', email: 'reception@demohospital.ng', note: 'Register patients and manage appointments and queue', route: 'reception' },
  { id: 'st_h_duty', label: 'Ward duty desk', email: 'dutydesk@demohospital.ng', note: 'Record operational updates and escalate nursing coverage gaps', route: 'nursing' },
  { id: 'st_h_aux', label: 'Auxiliary staff', email: 'aux@demohospital.ng', note: 'Record support notes and escalate on Medical Ward', route: 'nursing' },
  { id: 'st_h_pos', label: 'Pharmacy cashier', email: 'counter@demohospital.ng', note: 'Review your own counter receipts', route: 'dashboard' },
  { id: 'st_h_cash', label: 'Chief cashier', email: 'cashier@demohospital.ng', note: 'Review bills and record patient payments', route: 'cashier' },
  { id: 'st_h_pharm', label: 'Pharmacist', email: 'pharmacy@demohospital.ng', note: 'Manage medicine stock and dispense prescriptions', route: 'inventory' },
  { id: 'st_h_nurse', label: 'Nurse', email: 'nursing@demohospital.ng', note: 'Open the shift worklist, shared ward chart and medication rounds', route: 'nursing' },
  { id: 'st_h_nurse_relief', label: 'Incoming nurse', email: 'relief@demohospital.ng', note: 'Accept an offered handover and take over the patient worklist', route: 'nursing' },
  { id: 'st_h_chew', label: 'CHEW / nursing support', email: 'chew@demohospital.ng', note: 'Review assigned ward support and escalation', route: 'nursing' },
  { id: 'st_h_mortuary', label: 'Mortuary Attendant', email: 'mortuary@demohospital.ng', note: 'Receive, track and check tagged cases', route: 'mortuary' },
  { id: 'st_h_lab', label: 'Laboratory Scientist', email: 'lab@demohospital.ng', note: 'Take walk-in and doctor requests, collect specimens, enter results', route: 'diagnostics' },
  { id: 'st_h_doctor_bassey', label: 'Receiving doctor · Dr Bassey', email:'doctor.bassey@demohospital.ng', note:'Review sample consultations and handovers', route:'doctor' },
  { id: 'st_h_doctor', label: 'Doctor', email: 'doctor@demohospital.ng', note: 'Review patients and clinical work', route: 'doctor' },
]

export const DEMO_TOUR = [
  { title: 'Start as the hospital admin', detail: 'Review the hospital overview and its current activity.', role: 'st_h_admin', route: 'dashboard', action: 'Open dashboard' },
  { title: 'Mortuary', detail: 'Receive a tagged case, review holds and check release authority.', role: 'st_h_mortuary', route: 'mortuary', action: 'Open mortuary' },
  { title: 'Set up the hospital', detail: 'Review departments, workspace settings and hospital preferences.', role: 'st_h_admin', route: 'settings', action: 'Open settings' },
  { title: 'Manage staff access', detail: 'Review staff roles, permissions and account status.', role: 'st_h_admin', route: 'staff', action: 'Open staff' },
  { title: 'Review device access', detail: 'See how hospital admins review and manage device access.', role: 'st_h_admin', route: 'devices', action: 'Open devices' },
  { title: 'Register a patient', detail: 'Use reception to find or register a patient and start a visit.', role: 'st_h_recep', route: 'reception', action: 'Open reception' },
  { title: 'Follow a patient through the queue', detail: 'Review patient flow between reception, clinical care and other departments.', role: 'st_h_recep', route: 'queue', action: 'Open queue' },
  { title: 'Record vitals and hand over', detail: 'As the nurse, record vitals for an outpatient under Outpatient triage and hand them over to the doctor.', role: 'st_h_nurse', route: 'nursing', action: 'Open nursing' },
  { title: 'Run a consultation', detail: 'Open the handed-over patient, write the consultation note, order an investigation or prescription, then sign and send the patient on.', role: 'st_h_doctor', route: 'doctor', action: 'Open consultations' },
  { title: 'Release a lab result', detail: 'As the lab scientist, release the result. The doctor sees it on the same encounter.', role: 'st_h_lab', route: 'diagnostics', action: 'Open lab worklist' },
  { title: 'Manage medicine stock', detail: 'Review the sample medicines and inventory levels.', role: 'st_h_pharm', route: 'inventory', action: 'Open inventory' },
  { title: 'Dispense a prescription', detail: 'Open the pharmacy dispensing workflow and review pending prescriptions.', role: 'st_h_pharm', route: 'dispensing', action: 'Open dispensing' },
  { title: 'Review bills and payments', detail: 'Use the cashier workspace to review bills and sample payment records.', role: 'st_h_cash', route: 'cashier', action: 'Open cashier' },
  { title: 'Explore reports', detail: 'Return to the admin role and review operational reports.', role: 'st_h_admin', route: 'reports', action: 'Open reports' },
]

// The last demo role picked, so the role picker and switcher start there next time.
const LAST_ROLE_KEY = 'dibia.demo.lastRole'
export function rememberDemoRole(roleId) {
  try { localStorage.setItem(LAST_ROLE_KEY, roleId) } catch { /* private mode */ }
}
export function lastDemoRole() {
  try {
    const id = localStorage.getItem(LAST_ROLE_KEY)
    return DEMO_ROLES.some((role) => role.id === id) ? id : DEMO_ROLES[0].id
  } catch {
    return DEMO_ROLES[0].id
  }
}
