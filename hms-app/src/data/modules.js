// Tenant module catalog used by the local Demo Hospital admin. Live tenants
// receive the authoritative catalog and entitlement state from the backend.
export const DEMO_MODULES = [
  { code: 'reception', name: 'Reception', description: 'Patient registration, identity and visit opening', category: 'operations' },
  { code: 'queue', name: 'Queue', description: 'Care routing and visit flow', category: 'operations' },
  { code: 'cashier', name: 'Cashier', description: 'Patient billing, payments and receipts', category: 'finance' },
  { code: 'inventory', name: 'Inventory', description: 'Medicine stock, batches and expiry control', category: 'operations' },
  { code: 'reports', name: 'Reports', description: 'Hospital operational and financial reports', category: 'administration' },
  { code: 'patient-management', name: 'Patient Management', description: 'Central patient registry and visit history', category: 'core' },
  { code: 'appointments', name: 'Appointments', description: 'Scheduling, follow-ups and reminders', category: 'operations' },
  { code: 'emr', name: 'Electronic Medical Records', description: 'Clinical encounters, diagnoses and notes', category: 'clinical' },
  { code: 'laboratory', name: 'Laboratory Management', description: 'Requests, samples, results and verification', category: 'clinical' },
  { code: 'pharmacy', name: 'Pharmacy Management', description: 'Prescriptions, dispensing and medicine stock', category: 'clinical' },
  { code: 'billing', name: 'Billing & Accounts', description: 'Invoices, payments, receipts and insurance', category: 'finance' },
  { code: 'inpatient', name: 'Inpatient Management', description: 'Admissions, wards, beds and discharge', category: 'clinical' },
  { code: 'radiology', name: 'Radiology & Imaging', description: 'Imaging requests, worklists and reports', category: 'clinical' },
  { code: 'hr', name: 'HR & Payroll', description: 'Staff, attendance, leave and payroll', category: 'administration' },
  { code: 'analytics', name: 'Advanced Analytics', description: 'Cross-department operational insights', category: 'administration' },
  { code: 'telemedicine', name: 'Telemedicine', description: 'Remote consultations and secure sessions', category: 'clinical' },
]

export const DEMO_MODULE_CODES = DEMO_MODULES.map((module) => module.code)
