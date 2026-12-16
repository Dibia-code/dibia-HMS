# Patient app: what it must show (requirements collected so far)

There is **no patient app yet**. `ROLE-MODULE-AUDIT.md` lists a future *Patient Portal* role. This file collects everything decided while building the staff app that has to show up on the patient side, so whoever builds it (person or AI) does not miss it. Add to it whenever a staff feature has a patient-facing side.

Read `CLAUDE.md` first (stack, data layer, data-sharing rule).

## Non-negotiable rules

- **Data-sharing rule** (`hms-app/src/lib/consultationRecord.js`, tests in `hms-app/tests/consultationRecord.test.js`): history of presenting complaint (HPC) and treatment plan stay **private to the facility**. Anything that leaves the facility (patient app, cross-facility summary, FHIR export, referral) goes through `crossFacilitySummary(note)`, not raw notes.
- **#21 decision (owner, Dec 2026)**: the cross-facility / patient summary may also carry **charts (vitals and observations)** and **current medicines** for chronic care. HPC and plan still private. Hospitals agree to this in the terms of service.
- A patient sees **only their own** records (tenant-scoped, patient identity only). Parents/guardians see a child's record through an explicit link (to be designed; not built).
- Identity checks never display the date of birth (`dobMatches` in reception). Apply the same idea: the app should not reveal identifiers to someone who has not proven who they are.
- Tribe and religion are only recorded when the hospital turns on *Record tribe and religion*; never show or export them by default.
- Every staff opening of a record is logged (`useRecordView`, *Access history*). The patient should be able to see **who viewed or changed their record and when** (from `audit_log`, staff names and roles; no internal notes).

## What the patient should see (from staff features already built)

| Area | Staff feature (where) | Patient side |
| --- | --- | --- |
| Allergies, blood group, genotype, past operations | Patient record (`features/reception/PatientRecord.jsx`) | Read-only summary; ask the patient to confirm or report changes (staff verify before it changes the record) |
| Vitals / observations | TPR chart, NEWS2 (`features/ward/NursingProcess.jsx`, `lib/vitalsChart.js`) | Simple trend of their own readings (BP, weight, sugar for chronic care). **No NEWS2 or alarm wording** to patients; show plain values and the date. Reuse `interpretVitals` only with patient-safe wording |
| Current medicines | Prescriptions, ward orders, home medicines (`lib/activeMedicines.js`) | List of current medicines with dose and frequency, refill reminders; interaction/allergy alerts stay staff-side |
| Lab results | Diagnostics (`features/diagnostics/`, `lib/labForms.js`), result media | Released results only (after the lab scientist releases them), with reference ranges and H/L flags; the doctor may choose to hold a result until it is discussed |
| Bills and receipts | Cashier (`lib/billing.js`, `lib/tax.js`) | Bills, payments, receipts with VAT breakdown (zero-rated medical items), outstanding balance, HMO cover |
| Visits and next steps | Queue status (`lib/visitFlow.js` `statusNote`) | Where they are now ("At cashier", "Pending discharge") and what happens next, in plain words |
| Growth (children) | WHO growth charts (`features/growth/GrowthPanel.jsx`, `lib/growth.js`) | Parents see the weight and height charts with the WHO curves and a plain reading ("growing along her curve" / "please come back for review"). Use the same WHO data; no z-scores unless asked |
| Pregnancy and labour | Partograph (`PartographChart`) | Not a live view in labour. Afterwards: delivery summary (date, mode, baby's weight). Antenatal visit records, when built |
| Surgery | Theatre (`features/theatre/`, `lib/surgery.js`) | Booking date, pre-op instructions (fasting), discharge instructions; not the op note itself unless the doctor shares it |
| AI features | Doctor-paid AI scribe (`backend/src/ai-scribe.js`, not wired yet) | Patients must be told when an AI tool was used on their record (consent wording). Never send identifiers to the AI (`maskIdentifiers`) |

## Design notes for the patient app

- Offline-first like the staff app (patients in Nigeria often have patchy data); low-end Android first; works at 360px.
- Plain English first; plan for Pidgin, Igbo, Yoruba and Hausa.
- Charts for patients show the **answer first** (value, date, a plain sentence), graph second, the same as the staff charts.
- Don't show staff-only alarms (NEWS2 escalation, partograph action line, interaction overrides). Those are for clinicians.
- Notifications: results ready, bill ready, medicine refill, appointment, child's next weigh-in or immunisation.

## Open questions for the owner

- Guardian access for children and for adults who need a carer.
- Which results are released to the patient automatically, and which wait for the doctor.
- Whether the patient can download or share their summary with another facility themselves.
