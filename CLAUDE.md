# Dibia HMS — notes for AI agents and developers

Hospital management system for i.ebbing Ltd / Dibia. Offline-first React apps with a Node backend on Supabase.

## Stack

| Part | Path | Tech | Runs on |
| --- | --- | --- | --- |
| Hospital app (staff workspaces + `/demo`) | `hms-app/` | React 18, Vite 6, React Router 6, IndexedDB (`idb`), PWA | Vercel |
| Super Admin console | `console-app/` | React 18, Vite 6 | Vercel |
| API | `backend/` | Node ≥22, Express, Supabase Auth + Postgres | Render (`dibia-hms-frontend-2ftu.onrender.com`) |
| Design references | `design-prefrence/`, `docs/` | HTML/Markdown | — |

No TypeScript. Imports use the `@/` alias for `hms-app/src`. No CSS framework: tokens and shared classes live in `hms-app/src/styles/`, and feature CSS sits beside its feature.

## Run it

```sh
cd hms-app && npm ci && npm run dev        # http://localhost:5173 → open /demo
cd hms-app && npm run build                # what Vercel runs (vite build → dist/)
cd hms-app && npx eslint src               # 0 errors expected; some react-refresh warnings pre-exist
cd hms-app && node --test tests/           # frontend unit tests (plain JS libs only)
node --test backend/test/                  # backend ward-chart tests
cd backend && npm ci && npm run dev        # API; needs backend/.env (see backend/README.md)
```

On Windows PowerShell, `npm.ps1` is blocked by execution policy on the owner's machine. Use `npm.cmd`.

## Deployment (read before pushing)

| Vercel project (team `dibia`) | URL | Source | Notes |
| --- | --- | --- | --- |
| **dibia-hms-demo** | https://dibia-hms-demo.vercel.app/demo | GitHub `Dibia-code/dibia-HMS`, root **`demo-site/`**, production branch **`review/clinical-and-cashier-workflows`** | Shared with prospective clients. Browser-only; no API |
| dibia-hms | https://dibia-hms.vercel.app | GitHub `Dibia-code/dibia-HMS`, root `hms-app`, production branch `main` | Has `/api` proxy to the Render backend |
| dibia-hms-cpjv | https://dibia-hms-cpjv.vercel.app | Same repo, root `console-app`, branch `main` | Console |

**Pushing to `review/clinical-and-cashier-workflows` redeploys the demo** (about 1–2 minutes). `demo-site/` builds `hms-app` and runs `hms-app/scripts/prepare-demo-deploy.mjs --out ../demo-site/dist` (adds the `/` → `/demo` redirect). `demo-site/vercel.json` deliberately has no `/api` proxy, unlike `hms-app/vercel.json`. The public demo must never reach the production backend: after each deploy, `https://dibia-hms-demo.vercel.app/api/health` must return 404. Deploys from `main` are disabled for this project.

Manual fallback (CLI upload, only if Git deploys break): `cd hms-app && npm run build && node scripts/prepare-demo-deploy.mjs && cd dist-demo && vercel deploy --prod`.

The app is a PWA (`registerType: 'prompt'`): first-time visitors get the new build at once, and returning visitors see an "A new Dibia update is ready → Update" banner (`components/PwaUpdatePrompt.jsx`) until they click it.

Git rules from the owner:
- Push feature work only to the review branch that feeds the demo (`review/clinical-and-cashier-workflows`). Never push to, merge into or open PRs against `main` without explicit approval.
- Remote is `https://Dibia-code@github.com/Dibia-code/dibia-HMS.git`. Push as the `Dibia-code` GitHub account. Never push through the `blackandboldenugu` account; it belongs to a separate business.
- Commit identity used in this repo: `Dibia <dibiateam@gmail.com>`.
- No `git reset --hard`, force pushes or branch deletion without asking.

Other branches: `review/diagnostics` is one commit ahead on Diagnostics (`d8d2b74`, connects encounters to the lab scientist's Diagnostics worklist) and is **not** merged into the demo branch.

## Module map (`hms-app/src`)

| Area | Where | Notes |
| --- | --- | --- |
| Routing and guards | `router.jsx`, `auth/guards.jsx` | `guarded(path, element, perms, moduleCode)`; `/demo` → `pages/Login` role picker |
| Roles and permissions | `auth/roles.js`, `auth/permissions.js` | Access = union of roles' permissions; per-role matrix in `ROLE-MODULE-AUDIT.md` |
| Navigation | `components/shell/nav.js` | One sidebar section per department (Reception, Doctors, Nursing, Laboratory, Cashier, Pharmacy, Admin); `demoRole` gates demo-only items |
| Data layer | `data/repository.js`, `data/db.js`, `data/schema.js`, `data/sync.js` | IndexedDB stores, outbox sync to `/api` for live tenants |
| Demo seed | `data/seed.js` (`hosp_demo`, patients incl. **Emeka Nnamdi** `pt_3`), `features/demo/` | Demo roles + walkthrough in `features/demo/demoData.js` |
| Reception | `features/reception/` | Register/find patient, open visit, route to department and doctor |
| Queue | `features/queue/` | Visit statuses: `waiting`, `with_doctor`, `at_pharmacy`, `at_cashier`, `closed` (`lib/hospital.js`) |
| Nursing | `features/ward/WardPage.jsx` (route `nursing`), `features/nursing/OutpatientTriage.jsx` | Outpatient triage + ward shift worklist, medication rounds |
| Doctor | `features/doctor/` (`DoctorPage`, `ClinicalVisit`, `ConsultationPrescription`, `ClinicalInbox`) | Consultations, ward rounds |
| Laboratory | route `laboratory` → `ClinicalInbox laboratory`; route `diagnostics` → `features/diagnostics/`; `features/laboratory/ResultMedia.jsx` | Simple lab requests vs billed Diagnostics orders. Lab attaches result photos/videos (store `result_media`, Demo Hospital only, Blobs in the browser; limits in `lib/resultMedia.js`) |
| Pharmacy | `features/dispensing/`, `pos/`, `inventory/` … | Prescriptions arrive from the doctor |
| Cashier | `features/cashier/` | Bills from `visit.charges` via `lib/billing.js` (`settlement`) |
| Feedback notebook | `feedback/` | See `docs/feedback-notebook.md` |

### Patient journey (demo)

Reception opens visit → **Nursing** records vitals under *Outpatient triage* and hands over (`clinical.triage_handover`) → **Doctor** clicks the patient (or *Clerk patient*) in *Doctors → Consultations*, writes the note, orders lab (simple request or billed Diagnostics order) and/or prescription, then signs with a next step → status moves to `at_pharmacy` / `at_cashier` (complete, follow-up and referral go to Cashier) → **Lab** releases results back to the encounter → **Cashier** collects against the bill.

Admission and ward care (demo): the doctor signs with next step *Request admission* → Queue shows "Admission requested" → ward desk/reception clicks *Record admission* (doctor and ward prefilled from the request; occupied beds are hidden and blocked, `lib/wards.js`) → the patient appears in *Ward rounds* and on the nursing shift worklist. Demo wards are seeded once (`DEMO_WARDS` in `data/seed.js`); each ward's lead from Ward settings starts as the RN on duty, and a ward with no lead shows a **coverage gap** that the desk/doctor/admin escalates and the admin (duty manager) closes by offering duty to a nurse. Nurse-to-nurse handover: *Offer handover* → incoming nurse *Accept nursing duty*. **Facilities without an RN are normal in Nigeria**: by default (`wardCover: 'flexible'`, Nursing → Ward settings) a doctor or nursing-support staff (a nurse account without a verified NMCN licence, e.g. a CHEW or auxiliary nurse; demo role *CHEW / nursing support*) can *Take ward duty* on a coverage gap, chart and give medicines; nursing support must name a supervising doctor or nurse, and every entry is labelled (`COVER_LABELS` in `backend/src/ward-chart.js`, `buildCoverKinds`). Hospitals can choose *Registered nurses only* (`rn_only`; backend `PUT /settings/ward-cover`). Doctors can record vitals inside the consultation when no nurse triaged the patient (`clinical.vitals_recorded`). The demo runs the same rules as the backend (`backend/src/ward-chart.js`) through `features/ward/wardData.js`, for every current admission.

Clinical writes go through `repo.recordDemoClinical({ visitId, revision, actorId, action, change })`: role check, branch check, doctor assignment, optimistic revision, audit log entry. Only `hosp_demo` uses this path so far.

### Data-sharing rule (do not break)

History of presenting complaint and treatment plan stay private to the facility. Only presenting complaint and drug/allergy, past medical/surgical, and family and social history may go into a cross-facility patient record. `src/lib/consultationRecord.js` holds the allow-list (`CROSS_FACILITY_FIELDS`). Any future sharing path (FHIR export, network summary, referral to another facility) **must** use `crossFacilitySummary(note)`. `tests/consultationRecord.test.js` enforces this. No cross-facility sharing path exists yet.

### Review fixes (P0, Dec 2026)

- **Medicine safety** (`lib/interactions.js`, `lib/activeMedicines.js`): rules are a data table; each new line is checked against the patient's pending/recent prescriptions, ward orders and home medicines, for allergy, interaction and duplicate (same drug or class). The doctor's prescription form needs an acknowledgement before sending (`acknowledgedAlerts` on the prescription); the pharmacy queue, prescription page and approval step use the same checks, one entry per alert.
- **VAT** (`lib/tax.js`): every bill line and product has `taxClass` zero_rated | exempt | standard. Medical items are zero-rated (NTA 2025), the levy is exempt, retail categories default to standard; the accountant confirms. VAT is charged on standard-rated lines only; bills, receipts and POS show the breakdown. Admins edit the rate in Settings → Billing and VAT (opens by default for admins). IndexedDB v9 assigns classes to cached products; `backend/supabase/migrations/202612090001_vat_tax_classes.sql` is **not applied**.
- **Orders need a note**: prescription, lab and billed-investigation orders need the presenting complaint (reason for visit) and a working diagnosis/assessment (`orderBlockers`); a visit cannot be closed as Discharged while the doctor's note is an unsigned draft (`unsignedNoteBlocksClose`, enforced in `repo.updateVisit`). The pharmacist sees the linked working diagnosis.
- **Ward rounds**: any doctor at the branch can review a current admission (rounding/on-call doctor), entries signed by author; after discharge only the responsible doctor (`ward-chart.js` `wardAccess`, `lib/consultation.js` `isOpenForWardRound`). An admin who is also a doctor gets both roles on their staff record.
- **Walk-in pharmacy customers** (not seen at the hospital): pharmacists can sell over the counter (`pos.sell`; `backend/supabase/migrations/202612090002_pharmacist_walk_in_sales.sql` **not applied**) with cash, POS/card, transfer or credit and an optional name/phone. Prescription-only and controlled medicines go through Dispensing → *Walk-in or outside prescription* (light pharmacy record, same safety checks). Both count as pharmacy revenue (Reports → Pharmacy walk-in sales).
- **Demo**: the header has a *Viewing as* role switcher; the last role is remembered (`dibia.demo.lastRole`).
- **Pharmacy overrides**: expired stock is a hard stop (never drawn, no override); the pharmacist can *Suggest alternative* or *Mark as out of stock* (reason required; line closes as not supplied). The approval dialog has one checkbox per alert, and interaction/allergy/duplicate overrides each need their own reason; each override is one audit entry (`override.<kind>`), deduped across lines. The demo pharmacist (PIN 1234) also holds the superintendent role, which is what `PHARMACY_APPROVE` needs.
- **Laboratory** (route `diagnostics`, nav *Lab worklist*; the lab role lands here): walk-in or outside-referral patients are registered at the lab (`repo.registerLabWalkIn`: light record, lab-only visit sent to Cashier, referring doctor/facility kept). Requests are a slip per department (`lib/labForms.js` `REQUEST_FIELDS`, required ones enforced in `repo.orderDiagnostic`): tick tests, then specimen/fasting/antibiotics/LMP/etc. Results use per-department layouts (`resultLayout`): tables with units and sex-specific reference ranges and automatic H/L/Abnormal flags, microbiology culture + S/I/R sensitivity, urinalysis dipstick + microscopy, narrative histology/imaging/ECG. Catalogue in `lib/diagnostics.js` (`form` + `fields`; includes every test on the Parklane chemical pathology form, extended haematology, HVS wet prep, Gram stain, occult blood, full Widal, 2D echo and Physiotherapy). Ranges are textbook adult values for the demo; each facility must confirm its own. Sample orders seeded once (`ensureDiagnosticsDemoSeed`, flag `demoLabSeeded`). The Parklane paper forms are in `docs/reference-forms/` (blank copies, index and gap list); filled forms with patient details stay on the owner's PC only and never go into git. *Quick lab notes* (route `laboratory`) is the older free-text request.
- **Responsive**: phones and tablets up to 1024px use the slide-out sidebar; `DataTable` rows become labelled cards when the table's container is under 560px (container query, `data-label`); the header shrinks instead of overflowing. Checked at 375, 768 and 1024px on every main route (no horizontal scroll).
- **Doctor clerking screen** (`ClinicalVisit.jsx`, `clinical.css`): banner with sex/age/IDs, allergy flag and vitals tiles; the note is numbered sections in history-taking order with Shared/Private tags (the data-sharing rule above); next step as buttons; sticky Save/Sign bar; orders as Prescription / Lab and imaging / Quick lab note tiles.
- **#21 decision (owner, Dec 2026)**: the future cross-facility summary should also carry charts (vitals and observations) and current medicines for chronic care. History of presenting complaint and treatment plan stay private. Hospitals will see this in the terms of service. Not built yet.

### Added 10 Dec 2026

- **Theatre** (route `theatre`, `features/theatre/`, `lib/surgery.js`, store `surgeries`, IndexedDB v10, Demo Hospital only): cashier or doctor books (fees go on the visit bill), stages booked → pre-op → in theatre → recovery → completed, blockers per stage, "Tap now" times, WHO checklist, event log, items used (FEFO stock draw + charge), counts, op note (incl. sutures, histology, photography), recovery obs + Aldrete, discharge.
- **Ward nursing** (`features/ward/NursingProcess.jsx`, `lib/vitalsChart.js`, backend kinds in `ward-chart.js`): nursing notes with shift summary; structured vitals with a TPR/BP/SpO₂ chart (old free-text observations are parsed); admission assessment; care plan with evaluations (addenda); partograph (alert/action lines, FHR alarm; hidden for male patients).
- **Admin dashboard** (`features/dashboard/AdminGlance.jsx`, `lib/adminGlance.js`): patients and money per day, bed occupancy, theatre, lab turnaround.
- **Access audit**: every record open is logged (`useRecordView`, `repo.logRecordView`, 10-minute dedupe); Audit page Viewed/Changed filter; patient record Access history tab.
- **Reception**: walk-ins straight to lab or pharmacy (setting `directWalkIns`); identity check asks for the DOB and never shows it (`dobMatches`); patient record shows allergies first, blood group, genotype, age from DOB, past operations; tribe/religion only with the setting *Record tribe and religion* (`sensitiveDemographics`, off by default).
- The lab role is shown as **Laboratory Scientist**; the internal role id stays `laboratory_technician` (database, policies).

### Added 12 Dec 2026 (team feedback)

- **Clerking / ward round screen**: *Hide patient background* toggle (remembered per browser, `dibia.clerking.background`); every note section is full width; all textareas grow with their text (shared `Textarea` auto-grows; plain `<textarea>` elements grow via a listener in `main.jsx`; opt out with `autoGrow={false}` or `data-fixed-height`).
- **Note assist** (`features/clinical-assist/NoteField.jsx`): phrase completion (`lib/phraseAssist.js`: phrase bank + the doctor's own signed sentences in localStorage `dibia.phrases.<user>.<field>`), accepted with Tab or the *Accept* button. Diagnosis fields suggest **ICD-10** codes (`lib/icd10.js`, WHO ICD-10 as used by NHIA; ~140 common diagnoses; `differentialsFor(complaint)` keyword map). Free text always allowed; chosen codes appear in the text as `(ICD-10 B54)` (`codesInText`).
- **Voice scribe** (`features/clinical-assist/VoiceScribe.jsx`, rules in `lib/scribe.js`): Web Speech API, continuous; start with a tap, F9 or a foot pedal mapped to F9; say a section name to move ("Findings…", "Post-op orders…"), "scratch that", "new line", "stop dictation". Spoken units/frequencies become standard abbreviations. On clerking, ward rounds and the theatre op note. Chrome's speech service may send audio to Google unless `processLocally` is supported (the dock says which). No LLM yet: structuring with Claude would need a backend endpoint and the owner's decision on data leaving the facility.
- **Queue status moves by itself**: typing in the note autosaves a draft and moves *Waiting* → *With doctor* (opening a record does not; the prefilled allergy line does not count). Full payment moves an outpatient whose doctor chose a leaving next step (or a pharmacy-only walk-in) from *At cashier* → *Pending discharge* (`readyToLeaveAfterPayment` in `data/repository.js`, also on transfer confirmation). Queue cards show why (`lib/visitFlow.js` `statusNote`); the dropdown is only for corrections; pending discharge shows a one-tap *Discharge*.
- **Surgery** (nav label, route still `theatre`): separate tabs Booked and pre-op · In theatre · Recovery · Past · Cancelled (`?tab=`).
- Lab request slips fit narrow containers (clerking screen, phones).

### Charts (12 Dec 2026)

- **TPR / observations chart** (`VitalsChart` in `features/ward/NursingProcess.jsx`, helpers in `lib/vitalsChart.js`): one grid like the ward's paper chart: day columns with 4-hourly slots (6 10 2 6 10 2 WAT), temperature (blue), pulse (red), respiration (green) and, when recorded, Glasgow Coma Scale (brown) in bands with their own left scales; BP as a systolic→diastolic arrow on a 0–280 right-hand scale; rows for NEWS2, GCS E/V/M, pupils, SpO₂, pain, urine, stool, weight. Range 24 h / 3 days / 7 days / all (24 h by default on phones), hover card, full-screen view, table view.
- **NEWS2** (`news2()`, RCP SpO₂ scale 1) per complete set; ACVPU and *on oxygen* are recorded on the observation form (a GCS below 15 counts as reduced consciousness when ACVPU is blank). Banner when the latest score needs escalation; next observations due from the NEWS2 frequency (`nextObsDue`).
- **GCS and pupils** on the observation form (*Neurological observations*); backend validation in `ward-chart.js` (`gcsEye/gcsVerbal/gcsMotor`, `pupilLeft/Right` + reaction).
- **Partograph** (`PartographChart`): modified WHO layout on one half-hour axis (FHR, liquor, moulding, cervix X with alert/action lines and descent O, contractions boxes by duration, oxytocin, drugs, maternal pulse/BP, temperature, urine); FHR (30 min) and VE (4-hourly) due times.
- **Plain-language reading** under each chart (`interpretVitals`, `interpretPartograph`): fixed rules, no AI, with a *How to read this chart* key. A deeper AI reading would be a paid per-doctor feature.
- Readings are keyed into the forms; tapping an empty slot/column on a chart opens the form with that time filled in (`ActualTime at`).
- Doctors see the same chart and partograph in the ward round (*Observations chart, partograph…* panel, open by default on maternity/labour wards).
- **Growth charts** (`features/growth/GrowthPanel.jsx`, maths in `lib/growth.js`, data `lib/whoGrowthData.js`): WHO Child Growth Standards 0–5 y and WHO Growth Reference 5–19 y, LMS from the official WHO expanded z-score tables (downloaded from who.int 12 Dec 2026, sampled weekly/monthly; regenerate rather than edit; loaded lazily, ~15 KB gzip). Weight-, length/height-, weight-for-length/height-, BMI- and head circumference-for-age; z-score lines (green median, red ±2, black ±3); 0.7 cm lying/standing correction; WHO restricted z beyond ±3 for weight indicators; MUAC classification 6–59 months. Plain-language reading (WHO classes, centile crossing, growth faltering). Measurements stored on `patient.growth` (audit `patient.growth_recorded`). Shown for under-19s in outpatient triage (*Growth chart* button, nurse order: form first) and on the doctor's clerking screen (reading first). Demo child: Blessing Uche (`pt_4`, ~21 months, weight faltering).
- **Who reads first**: `ChartAudience` context (`hooks/useChartView.js`): doctors get the written reading above the chart (ward round, clerking); nurses get tiles, chart and form first. Band toggles (Show: temperature/pulse/respiration/GCS/BP) on the observations chart.
- **Digital vs paper view** (12–16 Dec 2026, owner: "don't just replicate paper"): the observations chart and partograph default to a *Digital* view; *Paper chart* switches to the paper layout (preference in localStorage `dibia.chart.view`, shared by both). Digital: BP in its own lane (`BP_BAND`) as systolic–diastolic bars with the value written on top, GCS as number rows (total + E/V/M) instead of a band, with a fall of 2+ points flagged (`interpretVitals`); partograph contractions as "number per 10 min" (amber under 3, red over 5) and maternal BP as bars. Paper: BP arrows on the right-hand scale, GCS band, contraction boxes (dotted/hatched/solid). Principle: the system computes the answer (NEWS2, GCS fall, WHO class, alert line) and shows it first; graphs stay only where the trend is the point (TPR/BP over days, weight/height over months, cervix over hours).
- Partograph contractions (paper view): five empty boxes per half hour; tapping a box (or a value on the FHR/cervix/pulse panels) in an empty column opens the form with time and value filled in.

### Owner decisions and open work (16 Dec 2026), read before continuing

Decided:
- **Charts open in the Digital view**; *Paper chart* stays one tap away (already built; keep it).
- **Labour chart: WHO partograph by default, WHO Labour Care Guide (2020) as an option** (built 16 Dec). Ward settings → *Labour chart* sets the hospital default (`PUT /settings/labour-chart`, `labourChart: 'who'|'lcg'`), and each ward can override it (`ward.labourChart`, null = hospital default). The first reading stores `start.method`, so a labour never switches chart half-way; readings from before the option count as partograph (`labourChartFor` in `lib/labourCareGuide.js`). LCG screen: `features/ward/LabourCareGuide.jsx`, Digital first (cards for cervix/FHR/contractions/mother with due times, cervical progress against the per-cm time limits, alert banner, plain-language reading), *Paper chart* = the LCG sheet as a grid with the alert column. Thresholds in `LCG_ALERTS` / `LCG_CERVIX_HOURS`, tested in `tests/labourCareGuide.test.js`; backend accepts the LCG codes (`LCG_CODES` in `ward-chart.js`) plus assessment and plan text. Same `kind: 'partograph'` events, so no new store or migration.
- **AI scribe: wire it, switched off by default** (`backend/src/ai-scribe.js`, committed but not mounted in `server.js`; migration `202612120001_clinician_ai_scribe.sql` **not applied**). Needs: `registerAiScribeRoutes(app, auth, asyncRoute, { query })` in `server.js`, backend tests with a fake client, a *Tidy with AI* step in the voice scribe dock that shows the doctor's plan status and consent wording, and suggestions the doctor reviews before anything is written. In the demo it must say plainly that it is not available. Env: `AI_SCRIBE_ENABLED`, `ANTHROPIC_API_KEY`, `AI_SCRIBE_MODEL` (default `claude-opus-5-5`), `AI_SCRIBE_HOURLY_LIMIT`. Testing it from devices costs Anthropic API usage (pay per token) on the owner's key, so keep it off until the owner turns it on.
- Supabase migrations stay unapplied while this is a demo.
- **Lab results to patients**: routine results (malaria, Widal, FBC…) go out on release; sensitive ones (HIV, hepatitis, histology…) are held for the requesting doctor (notified; send or call back for counselling), and in labs with no doctor the scientist's *Send to patient* asks for counselling first (or a skip reason). Every patient screen has a *next action*; medicine home delivery is noted for later. Details in `docs/patient-app.md`.

Still open (ask the owner):
- Growth chart tabs: show the trend charts (weight, length/height, head) first and the computed ones (weight-for-length, BMI) as a class with the chart on tap.
- PWA *Update* button reported stuck; Google Drive question.

**Patient app (not built)**: everything decided so far that must appear on the patient side is in `docs/patient-app.md`. Read it before building any patient-facing feature, and add to it when a staff feature has a patient-facing side.

Note: https://dibia-hms.vercel.app is built from `main` and does **not** have this work. Review on https://dibia-hms-demo.vercel.app/demo.

## Conventions

- Copy the existing feature pattern: page component + `usePageHeader`, shared UI from `@/components` (`Card`, `CardHead`, `Field`, `Pill`, `Button`, `DataTable`, `EmptyState`), live data via `useLiveQuery(() => repo.list(store), [repo])`.
- Money in the Diagnostics catalogue is integer kobo; visit charges and bills are naira (`naira()` in `lib/format.js`).
- Times shown in WAT (`Africa/Lagos`); see `features/doctor/clinicalFormat.js`.
- Demo data is fictional and stays in the visitor's browser. Don't put real patient data in seeds, docs or screenshots.
- Keep plain-JS helpers in `src/lib/` (testable with `node --test`); components only export components (react-refresh lint rule).
- Small, descriptive commits.

## Status (10 Dec 2026)

Done and live on the demo: Reception, Queue, Cashier (incl. shift close, pending transfers), Pharmacy/dispensing, Nursing ward charts and medication rounds, Diagnostics, ward rounds, and the Doctor Consultation flow (structured note, nursing triage handover, lab/Diagnostics orders, prescriptions, completion → queue status).

## What's left

- Merge `review/diagnostics` (`d8d2b74`) into the demo branch. Expect a conflict in `features/doctor/ClinicalVisit.jsx`, which now has both the simple lab request and the billed Diagnostics order form.
- Clinical writes (`recordDemoClinical`) are Demo Hospital only; live tenants need Supabase tables, RLS, sync allow-lists and backend policy for consultations, triage and orders (see `ROLE-MODULE-AUDIT.md`).
- Build the cross-facility patient record on top of `crossFacilitySummary()` only.
- Outpatient triage has no vitals range validation or early-warning scoring yet.
- Live (non-demo) result media upload needs backend storage (Supabase Storage) and RLS.
