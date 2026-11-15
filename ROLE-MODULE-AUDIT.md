# Dibia HMS role and module audit

Audit scope: the existing HMS frontend, local repository, backend policy, Supabase role permissions, dashboard routing, navigation, and seeded Demo Hospital data.

## Access model that must remain true

1. A hospital administrator controls tenant-wide module activation and staff access.
2. A staff member receives the union of the permissions from their assigned roles, minus explicit denies.
3. A permission does not automatically make a staff member part of another department. Navigation and dashboard composition must respect the job role as well as the action permission.
4. Workstation/device pairing is a utility available to staff who need it; it is not an Admin department.
5. Cash collection is separated by work area: the hospital Cashier collects patient bills, while a Pharmacy Cashier may collect pharmacy/OTC sales when the hospital enables pharmacy collection.

## Role-to-workspace matrix

| Role | Primary workspace | Required functionality | Must not receive by default |
| --- | --- | --- | --- |
| Super Admin | Platform / tenant administration | Tenant lifecycle, modules, support, audit and emergency administration | Routine clinical or cashier identity |
| Hospital Admin | Hospital Administration | All hospital modules, staff/role assignment, module activation, tenant settings, branding, audit history, branches and reports | Nothing within the tenant; actions remain audited |
| CEO / Owner | Hospital Administration | Full operational and financial visibility, staff, branches, audit, settings, reports and module activation | Nothing within the tenant; actions remain audited |
| Branch Manager | Branch Operations | Branch patients/queue, billing oversight, pharmacy/inventory oversight, expenses, reports and branch staff supervision | Tenant module activation, subscription control and cross-tenant administration |
| Receptionist | GOPD / Reception | Patient registration and search, visit opening, appointments and queue routing | Billing collection, pharmacy stock, prescriptions and Admin |
| Cashier | Patient Billing | Patient bills, payment collection, receipts, refunds, part-payments and shift close | Reception/queue, pharmacy POS, inventory, staff/admin and subscription |
| Pharmacy Cashier | Pharmacy Counter | OTC sales, pharmacy refunds, payment capture for pharmacy sales when enabled, inventory read access and shift close | Clinical dispensing, stock adjustment, purchasing and hospital billing |
| Pharmacist | Pharmacy | Prescription review/dispensing, stock/batch/expiry management and pharmacy safety checks | Patient billing, staff/admin and reception |
| Superintendent Pharmacist | Pharmacy Leadership | Pharmacist functions plus controlled-drug/override approval, stock oversight and pharmacy governance | Hospital-wide admin unless separately assigned |
| Dispenser / Technician | Pharmacy Dispensing | Work the prescription queue, pick batches, dispense and record returns | Stock receiving/adjustment, purchasing, POS and refunds |
| Inventory Officer | Inventory / Supply | Products, batches, stock movements, purchasing and stocktaking | Clinical records, patient billing and staff administration |
| Warehouse Officer | Warehouse | Transfers, central stock and stocktaking support | Patient billing, dispensing approval and staff administration |
| Sales Staff | Pharmacy Counter | OTC sales, customer credit lookup and inventory read access | Dispensing, refunds, purchasing and Admin |
| Accountant | Finance | Billing visibility, HMO receivables, expenses, reports and audit review | Subscription/module activation and clinical operations |
| Doctor | Clinical / GOPD | Assigned patient worklist, consultation/clinical notes, prescriptions, laboratory requests/results, doctor chat and leave requests | Reception registration, cash collection, stock mutation and Admin |
| Nurse | Clinical / Care | Assigned patient worklist, triage/vitals, care notes, queue coordination and leave requests | Prescribing, cash collection, stock mutation and Admin |
| Laboratory Technician | Laboratory | Test worklist, sample status, result entry/verification and return of results to the requesting doctor | Prescribing, dispensing, cash collection and Admin |
| Patient (future portal role) | Patient Portal | Own appointments, results, prescriptions, bills and messages only | Any staff or tenant administration capability |

## Findings and corrections

### Corrected in this pass

- Cashier had been granted patient/queue permissions by a later migration. This caused the Cashier dashboard and sidebar to render Reception work. Those permissions are now removed in the frontend matrix, backend policy, and a corrective Supabase migration.
- Pharmacy Cashier had been granted prescription dispensing and inventory mutation. Pharmacy Cashier is now limited to pharmacy counter sales, refunds, inventory read access and shift close.
- Dispenser had been granted inventory mutation. Dispenser now works the dispensing queue and can read stock, but cannot receive or adjust stock by default.
- Accountant had subscription management, which belongs to hospital administration. It is removed from the default role.
- Settings/device pairing was grouped visually under Admin. It now appears in a separate Workstation section so a cashier can pair a receipt printer without appearing to belong to Administration.

### Still required before the clinical workflow can be called complete

- The current codebase has no dedicated doctor, nurse or laboratory workspaces. Those roles still use the older patient/queue permissions and need a clinical data contract before those permissions can be narrowed safely.
- There are no durable entities yet for consultation notes, laboratory requests/results, doctor-to-doctor messages, leave requests, or patient portal identities. These need IndexedDB stores, sync allow-lists, backend policy, Supabase tables/RLS and audit events together.
- Demo module activation is tenant-level. Live tenants use the backend entitlement flow; Demo Hospital now has a local admin editor under Usage and billing that persists enabled module codes in the synthetic tenant and updates staff navigation/route locks.
- Hospital logo upload/branding is not yet a complete end-to-end capability. The backend has tenant logo metadata, but the HMS settings screen does not yet provide the full admin upload/save flow.

## Acceptance checks for the next clinical phase

- Cashier sees Dashboard, Cashier and Workstation only; direct Reception, Pharmacy, Staff, Subscription and Devices routes are denied.
- Pharmacy Cashier sees Dashboard, Pharmacy and Workstation only; direct Dispensing and Inventory mutation actions are denied.
- Dispenser can dispense and record a return, but cannot receive stock, adjust batches, purchase or sell OTC.
- Only Hospital Admin/CEO/approved platform administration can activate tenant modules or assign administrator permissions.
- Doctor can follow a patient from assigned worklist through consultation → prescription/lab request → result review → patient dispatch, with every transition audited.
- Laboratory Technician can only see assigned laboratory work, enter/verify results and return them to the requesting clinician.
- Patient portal records are tenant-scoped and limited to the patient identity.
