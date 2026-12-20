# Demo module coverage

Read against the integrated review branch. All guest sessions store sample data in the browser. The table lists backend evidence for staff mode. A table or route alone cannot prove a complete workflow. “Partial” includes shared storage with missing clinical rules, missing writes or incomplete integration.

| Area | Server and database evidence | Coverage |
|---|---|---|
| Landing, home, guest guide, role switching | No API required for guest sessions | Browser |
| Registration, reception | patients, visits, branches in sync | Partial |
| Queue | visits.status | Partial |
| Outpatient nursing triage | recordDemoClinical, no triage sync entity | Browser |
| Doctor worklist, clerking, orders, ward rounds | visits and prescriptions exist, encounter writes use recordDemoClinical | Partial |
| Voice and phrase assist | local phrases and speech, AI routes unmounted | Browser |
| Growth and child charts | local patient attributes, no validated server pathway | Partial |
| Ward admission, observations, drug rounds, labour charts | ward-routes.js, ward_events, ward_credentials, settings | Partial |
| Lab notes and result media | browser blobs, no wired patient storage endpoint | Browser |
| Diagnostics, lab release, imaging | no diagnostics in tenantEntities | Browser |
| Surgery and theatre | surgeries absent from sync | Browser |
| Pharmacy dispensing | prescriptions, dispensings, staff approval PIN route | Partial |
| Counter sales and customers | sales, customers, batches | Sync storage |
| Inventory and product photos | products, stock_movements, product-images | Sync and upload |
| Purchasing, warehouse, stocktaking | suppliers, purchase_orders, transfers, stock_counts | Sync storage |
| Cashier, receipts, refunds, expenses | payments, shift_reports, refunds, expenses. Provider settlement incomplete | Partial |
| HMO | hmo_claims | Partial |
| Dashboard, CEO and reports | admin summary, operations endpoints and local calculations | Partial |
| Staff, branches and devices | staff roles, branches, device and access endpoints | Server and sync |
| Settings | hospital_settings, ward and lab workflow gaps | Partial |
| Audit | audit_logs sync, view completeness unverified | Partial |
| Subscription | tenant_modules, module_entitlements, plans | Partial |
| Feedback and support | feedback and support routes and tables | Server |

Sources: hms-app/src/features, hms-app/src/data/repository.js, backend/src/server.js, backend/src/ward-routes.js, backend/src/supabase-sync.js, backend/src/supabase-store.js and backend/supabase/migrations. Verify access control, tenant isolation and offline reconciliation separately before any clinical use.

## Stage 4 changes on the review stack
Registration and queue now reject patient reassignment. Staff triage and consultations use the visit outbox with server revision and author checks. Diagnostic services, orders and theatre cases use migration 15. Staff and API share clinical rules. The isolated API exercise covers registration through consultation, a new allergy before dispensing, lab collection and theatre booking. Existing pharmacy, cashier, HMO and ward routes remain in use. This does not certify all combinations of permissions or all patient views. Patient media, end-to-end browser verification, independent security testing and device conflict handling remain open.
