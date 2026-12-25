# Upgrade progress

- [x] Brief copied. cmp exited 0 (22,768 bytes). No tracked repository instruction files found.
- [ ] PR security scans, review and adversarial tests

## STAGE 1: JOIN THE DEMO TO MAIN
- [x] 1. Find and record the branch the demo link is deployed from.
- [x] 2. Compare it with main: commits on each side, what exists on one side only, files that conflict. Include main's own demo.
- [x] 3. Check what deploys automatically when main changes.
- [x] 4. Tag both as `before-merge-main` and `before-merge-demo` and push the tags.
- [x] 5. Create `integration/demo-into-main` from main and merge the demo into it.
- [x] 6. Resolve conflicts one by one. Screens and workflow: prefer the demo. Sign-in, permissions, server, database, payments, syncing: prefer main.
- [ ] 7. Add a demo mode setting, OFF by default, and set up the two sites as in "One branch" above.
- [x] 8. List every demo module and whether it has a real server and database behind it. The demo keeps data in the browser, so merged screens are not yet real. Save the table and show it to me.
- [ ] 9. Merge into main, write `docs/MERGE_NOTES.md`, and tell me.

## STAGE 2: PATIENT SAFETY
- [ ] 1. Allergies ignored (critical)
- [ ] 2. Impossible vitals saved (critical)
- [ ] 3. Critical lab results (critical)
- [x] 4. Raised BP called normal (high)

## STAGE 3: MONEY AND DAILY WORK
- [x] 5. Blood count form (high)
- [x] 6. Missing fees (high)
- [x] 7. Pay before service (medium)
- [x] 8. Reports disagree (high)
- [x] 9. Small fixes

## STAGE 4: MAKE IT REAL
- [ ] 10. Server for every module (critical)
- [ ] 11. Syncing (critical)
- [ ] 12. Automatic payments (high)
- [x] 13. Privacy policy (high)

## STAGE 5: BUILD THE APPS
- [ ] 14. Which app where
- [ ] 15. Phone scope
- [ ] 16. Setup
- [ ] 17. Offline first
- [ ] 18. Notifications
- [ ] 19. Security
- [ ] 20. Keep it light
- [ ] 21. Computer app

## STAGE 6: HOSTING AND WORKING WITHOUT INTERNET
- [ ] 22. Hosting in Nigeria (build now, switch on later)
- [ ] 22b. Devices working together without internet

## STAGE 7: WHAT IS STILL MISSING
- [ ] 23. Old records import. From a spreadsheet or old system export. Trial run first. Suggest duplicates by name, birth date and phone; a person decides, and merges can be undone. Report rejected rows. Mark imported entries.
- [ ] 24. Appointments. Clinics, days, doctors, limits. Book, move, cancel, missed. Arrivals join the queue. SMS never names the clinic or illness.
- [ ] 25. Waivers. Social welfare approves full or part waivers with reason and limit, shown separately in reports.
- [ ] 26. Doctor levels. Student, house officer, registrar, consultant. Students only draft until a qualified doctor signs. They cannot prescribe, order or discharge. Set which actions need a senior.
- [ ] 27. Blood bank. Donors, donations, groups, screening, barcoded units, storage, expiry. Request, crossmatch, reserve, issue. Two staff confirm at issue and bedside. Block unscreened, reactive, expired or incompatible units. Emergency release needs a senior and reason. Record reactions and trace donor to patient.
- [ ] 28. Mortuary. Receive from ward, emergency or outside, recording time, who brought and who received. Barcoded tag, storage place, belongings, every movement. Link to confirmation of death and medical certificate of cause. Support unknown persons. Police or coroner hold blocks release. Post-mortem request and result. Daily charges and waivers. Release needs collector's identity, written authority, bill settled or waived, and two staff confirming the tag. Restrict access.
- [ ] 29. Births, deaths, discharge. Mother-baby link, death record, printable certificates in approved formats, discharge summary, referral letters.
- [ ] 30. Imaging. Requests exist. Add scheduling, safety questions (pregnancy, contrast allergy, kidney function), signed reports and critical alerts. Store large images outside the main database, not on phones by default.
- [ ] 31. Intensive care and special charts. Intensive care, fluid balance, newborn, antenatal. Check what exists.
- [ ] 32. NHIA claims. HMO receivables exist. Add enrolment checks, authorisation codes, tariffs, batches, rejections, resubmission.
- [ ] 33. Government statistics. Monthly NHMIS summary for DHIS2 and the disease surveillance list, using current official forms.
- [ ] 34. Staff rota, leave, attendance. No payroll.
- [ ] 35. Equipment, maintenance, oxygen, sterile supplies, laundry.
- [ ] 36. Incident reports and complaints.
- [ ] 37. Eye, dental, dialysis, physiotherapy and cancer forms.
- [ ] 38. In-app help desk and training mode.
- [ ] 39. Full export of a hospital's own data.

Security configuration added locally. Workflow absent before (exit 1). Scan results, review and test coverage pending.

## Stage 1 evidence
- Vercel production aliases READY. Demo a7933bb on review/clinical-and-cashier-workflows (demo-site). Staff and console 9d49d5e on main (hms-app and console-app). Check Render before cutover.
- git rev-list --left-right --count returned 0 90. Demo adds 120 files, modifies 64, deletes none. Main already had /demo, DemoGuide and guest roles. Demo extends those with role switching, more clinical and cashier workflows, ward charts, migration files and a separate static wrapper. Both remote before-merge tags verified with git ls-remote.
- GitHub returned zero open PRs at initial check. Local merge 2a7f0c8 had zero conflicts. The separate diagnostics tip d8d2b74 conflicts in repository.js, demoData.js, DiagnosticsPage.jsx and ClinicalVisit.jsx. Preserve it separately.
- Two new runtime tests failed before, then 63/63 frontend tests passed. Staff, console and demo builds succeeded. Local Chromium verified live sign-in at /demo?demo=1, guest login, switch, reload and zero demo API requests. Deployment pending owner preview review and explicit go.

## Owner additions after the original brief
- [x] Isolated draft PR 1 opened. Vercel integration previews READY at 36d9600.
- [ ] Main previews for staff and demo, owner review and explicit “go” before live changes. Preserve rollback deployments.
- [ ] Third main site staging with London API, fictional patients, all roles, sandbox payments, reset 03:00 Lagos and secure login handoff.
- [ ] Disposable workspace database only for tests.

London development only, verified by project metadata. Twelve regular migrations succeeded. Product images applied privately instead of publicly. Automatic approval review rejected the public bucket and paid AI scribe schema. AI remains disabled. Existing public image URL generation needs private read support.
- [x] Temporary network-isolated PostgreSQL 17 container, disposable storage, stub auth and storage schemas. Role count 20. Backend unit tests with empty environment except PATH and NODE_ENV passed 17/17. No automated tests use staging.
London now has all 14 original migration effects including public product storage and the inactive AI tables. The staging-only reset function is additional. Local reset checked twice with 12 samples and 19 roles. Scheduled workflow identity test failed before and passed after.
AI transcript regression failed before, passed after. Browser dictation restricted to on-device processing. Pricing estimates in SECURITY.md.
Private attachment helper failed before and passed after for lab, scan, document and patient photo. Not yet wired to live clinical screens. Public product bucket restored by owner decision.
Pre-build scribe comparison in AI_SCRIBE.md. Nigerian hosting or on-device only. No measurements without hardware and consented fictional recordings. Doctor review and signature mandatory.
Free Render dibia-staging-api and Vercel dibia-staging created. Staging configuration checks 1 failed before, 2 passed after. Integration source pending main authorization.
Module inventory in DEMO_MODULES.md. Compared feature directory list with server and sync entities. Browser evidence does not imply pilot readiness.
Staging TEST payment demo exercises signed delivery, server verification, duplicate, underpayment, expiry and reversal. Three payment tests pass. Sandbox adapter requires test key and provider webhook setup. No real ledger writes.
All three security jobs returned exit 1. Raw GitHub log download blocked. Added sanitized finding annotations without source excerpts or values.
Tenant regression tests cover all 19 staff roles. 18 initially failed, then 45/45 backend and staging tests passed with the scope guard.
Semgrep transfer TLS regression failed once then passed after requiring the repository CA. No import run.
Clean installs and staff, console and demo builds passed after dependency updates. Frontend 63/63 and isolated backend 46/46. Workbox glob override pinned at 15.0.8 for OSV findings in glob 11 and minimatch 10. Demo redirect found in generated HTML.
Owner superseded London development staging. Provision a separate staging project only at zero cost, pending Supabase organization selection. Development credentials never placed on Render. Added startup guard against URL substitution, 1 failing test before and 3 passing after.
OSV second pass required router 7.18.8 and compatible build package updates. Both React builds and guest role browser check passed. 63 frontend tests and 48 isolated backend tests passed.
Narrow Semgrep exceptions for static redirect and GitHub JWKS public key only. Fresh signed test token accepted and wrong audience refused.
Local demo build had overwritten staff dist, failing the password-form browser assertion. Separate dist-browser now preserves both outputs. Chromium rerun passed.

## Pre-revenue policy and isolated staging
- [x] Standing zero-spend rules in AGENTS.md. Supabase Free organization quoted $0/month but rejected project creation at its two-active-project limit. No new database or hosted connection. Existing environments left intact.
- [x] PR security scans passed on 9a77ddd (GitHub run 50418461159). Independent review and further staff security tests remain open.
- [x] Assistant routing failed before implementation. Six synthetic tests pass with controlled inputs, local model adapters, HTTP access checks and fallback. No clinical or remote inference enabled.
- [x] Staff assistant behind a separate opt-in UI flag. Failing client test then 64/64 passed. Local Chromium with stub session and API verified Pidgin selection, minimal payload, follow-up outage and usable menu.
- [x] Disposable PostgreSQL 17, Supabase Auth v2.199.0 and actual Node API smoke test passed twice. All 19 synthetic staff accounts signed in and the doctor/cashier permission split held. 12 synthetic patients after reset. Hosted staging still blocked.
Staging secret separation failed before and 4 config tests passed after. Three independent staging-only values generated privately outside git. No credentials deployed.
Scribe review extended with simultaneous GPU sizing, Whisper licensing, Nigeria cost sensitivity and explicit unmeasured English and Pidgin scorecards. No recordings, server quote or model binaries available.
Workflow guide measured in network-isolated 128 MiB, 0.1 CPU container. All 1,800 calls returned approved cards. 900 failed local socket attempts safely fell back. No model accuracy claim.

## Owner decision after inventory
- [x] No separate staging project. Keep London development and the staging tenant together. Only dibia-staging-api received the four approved values. Render Free, automatic deploy off. No production change. Original Render service auto-deploys main. No main merge before owner approval.
- [x] Restrict staging to training accounts. New tenant guard test failed before then passed, 56 backend and staging tests passed. Fixed missing mount in the disposable smoke harness. Supabase Auth, 19 synthetic logins, permissions and reset passed. Hosted deployment check pending.
Smoke tests now use HTTPS with an ephemeral trusted local certificate. Local integration passed. Hosted staging remains blocked on PostgreSQL 28P01 after URL normalization.
- [x] Staging console added at /console/login in shared staging build. No live platform token. Separate test Super Admin authenticates only to the training API, with browser-local fixtures. First test failed before implementation. 57/57 isolated tests passed, including console authentication, session revocation and privilege refusal. Local Chromium with simulated auth opened /console/overview and sent no platform requests. Remote access still depends on a working API.

## Stage 1 hosted verification at ec1d429
- [x] GitHub run 50452215507 passed Gitleaks, OSV-Scanner and Semgrep. The integration demo preview is ready. Both staging login pages returned HTTP 200 on the staging alias.
- [ ] Render startup failed with PostgreSQL 28P01. London inventory shows zero training patients, staff and tagged Auth accounts. Owner to correct the protected session pooler DATABASE_URL in dibia-staging-api. Deploy the reviewed staging revision, check health and provisioning, then deliver unique credentials privately. No automated tests against London.
- [ ] Main previews and nightly reset remain pending. Do not merge into auto-deploying main or switch live sites without explicit owner approval.

## Stage 1 after owner credential update
- [x] The previous 28P01 blocker is resolved. Staging /api/health returned 200 with the approved London reference. Found 12 training patients, 19 staff and 19 distinct tagged Auth roles. No reseed required. Console Super Admin uses the separate training sandbox.
- [x] Owner verified that the staging Nurse account signs in and the dashboard loads from the real London development database. Both login pages returned 200.
- [ ] Interactive Super Admin console verification remains pending.
- [x] Gitleaks v8.24.3 through a1becd6, all 164 commits including merges. Without exclusions one generic-api-key match in historical ward-handoff-demo.html line 62, verified localStorage identifier. Zero findings with the repository exclusion.
- [ ] Await owner confirmation of three Vercel production holds and live Render Auto-Deploy Off before merging PR 1. Preview main only. Wait for separate go before production.

## Stage 2 stack
- 01 Allergies. Owner confirmed Nurse sign-in separately. Red before shared guard, then 68 frontend and 57 backend/staging tests passed, staff build passed. Severe blocks at prescribing, dispensing, linked sales and ward rounds. Senior exception limited to signed-in superintendent pharmacist with documented reason at dispensing. Clinician review still needed for class coverage and end-to-end offline sync. Historical notes remain for manual review.
- 02 Vitals. NEWS2 exclusion failed before change. 71 frontend and 57 backend tests passed and staff app built. Provisional adult settings, manual confirmation for children pending consultant thresholds, correction history retained. Unknown ward age suppresses scoring.
- 03 Critical labs. Hb 3.0 failed before change. 73 frontend and 57 backend tests passed, staff app built. In-app escalation on current release after 30 minutes, adjustable by assigned laboratory head. Browser diagnostics only until server integration. No outbound messaging.
- 04 BP interpretation failed on the first reading, now passed. 74 frontend tests, 57 backend tests, staff build passed. Stage 2 review still needs end-to-end server integration for browser-only screens, clinician sign-off on age and allergy settings and an independent security review.
- 05 FBC. Minimum set failed before change. 76 frontend and 57 backend tests passed. Staff build passed. Catalogue checked for zero upper bounds. Differential tolerance is one percentage point.
- 06 Fees. Seed vi_6 had neither department nor charge. Unassigned registration also reproduced in fee helper. New consultations require a department. Configured levy already computed once. Daily Lagos review includes waived and emergency exceptions. No historic rebilling. 78 frontend and 57 backend tests passed, build passed.
- 07 Lab and imaging prepayment switches default off. Unpaid specimen collection test failed before fix. 79 frontend and 57 backend tests passed, staff build passed. Explicit administrator credit with reason or emergency bypass. Uses visit balance and applies to demo diagnostics pending Stage 4.
- 08 Reports. Management overview previously read one branch. Shared collection summary and scope tested with two branches. 80 frontend and 57 backend tests passed, build passed. Branch-limited readers remain scoped.
- 09 Partograph refusal failed before change. 81 frontend and 58 backend tests passed. Staff build passed. New cash receipts include tender and change, activity separator repaired, shared timestamps use Lagos, ward form date field constrained at 1040px. Visual check at 1040px outstanding.

## Stage 4 stack
- 10 Server integration. Cross-tenant upsert, audit append-only, clinical author and ward acknowledgement tests failed before changes. 81 frontend and 64 backend tests passed. Production-mode staff build passed locally. Isolated PostgreSQL/Auth exercise passed all 19 role logins, registration, queue, triage, consultation, signed note protection, allergy checks at prescribing and dispensing, specimen collection, theatre and reset. Migration 15 applied to London development only after disposable migration run. All three new tables verified RLS enabled. Review remaining view coverage and media separately. No live release.

### Stage 4 · 11 · Offline reconciliation
Stale patient edits now pause the queue and retain both versions for review in the patient record. The reviewer records a reason, keeps a set of fields and retains both allergy lists. Receipt collisions and prescription quantities are checked under server locks. Tracked stock changes queue after dispensing. Staff build, 81 web and 66 server tests passed. Disposable Postgres confirmed rejection of a second stale edit and acceptance of a reviewed revision. Still open for two-browser convergence, atomic multi-batch stock handling across interruptions and conflict review for other record types. Do not release yet.

### Stage 4 · 12 · TEST transfers
Staging simulator offers expiring fictional transfer identifiers for the synced bill, an SMS preview, reconnection checks and signed, verified events. Exact payments create a TEST receipt and update the shared ledger. The simulator exercises underpayment, overpayment, expiry, late payment, refund, reversal and duplicate delivery. A disposable Postgres replay confirmed one receipt, server pricing and refusal of a client edit. Staff build and 147 tests passed. Remains open for post-credit adjustments, provider settlement reconciliation, supervisor exceptions, printed bills, SMS delivery and Paystack/Flutterwave sandbox validation. No live keys, messages or transfers.

### Stage 4 · 13 · Privacy draft
Both notices are marked for lawyer review. They name i.ebbing Ltd, Supabase in Oregon, Render, Vercel, the hospital and support contact routes, NDPA rights, retention and breach reporting. Counsel must confirm the direct contact, schedules and cross-border safeguards before publication. Both builds and 149 tests passed.

### Stage 5 · 14 · Shared code
Kept the Vite PWA for hospital computers. No Tauri dependency. Expo phones and tablets can use the platform-independent @dibia/shared package under backend/src, with compatibility exports for staff and server builds. Shared safety, permissions, revision and queue rules have no native dependencies. Browser persistence and transport remain platform adapters. Phone installation and hardware checks are pending.

### Stage 5 · 15 · Phone roles
Shared navigation exposes 17 tasks across nursing, medical, lab, reception and management roles. Unknown and desktop-only roles have no phone tasks. Combined roles are deduplicated and denials are respected. Staff build and 151 tests passed. Navigation is not authorization. Device enrolment, clinical screens, barcode hardware and offline storage remain open.

### Stage 5 · 16 · Android preview
Expo SDK 58.1.4 and TypeScript role menu preview. No clinical data, sign-in or external calls. The preview configuration disables backups and OTA updates. Config test, type check and Android export passed (1.5 MB JavaScript bundle only). Android SDK absent in workspace. Signing choice requested before creating an installable APK. Owner retains release keys. Device verification and app size remain unmeasured.

### Stage 5 · 17 · Offline training drafts
The fictional adult nurse form saves each reading to SQLCipher on the device and checks BP locally. No storage fallback if encryption is unavailable. A temporary SQLite test verified restart, identity isolation, unsent retention and acknowledgement races. Four tests, type check, npm audit and 1.7 MB Android JS export passed. The eight-hour offline ceiling is provisional. The queue provides compressed deltas but has no connected clinical transport yet. Native encryption, prior sign-in, background retry, assigned caseload expiry, LAN and two-device recovery remain unverified. Never use clinical data.

### Stage 5 · 18 · Notification transport
Fixed text for seven alert types. Server-only FCM HTTP v1 adapter exercised against a stub. Denied and unregistered tokens trigger cleanup through an injected callback. No patient details in the outgoing message. No push can acknowledge a result. 72 backend, 81 web and 4 phone tests passed, plus the web build, TypeScript, npm audit and Android export. FCM remains disconnected pending the credential decision. Device registration, sign-out cleanup, event wiring, LAN alerts and native delivery tests remain open.

### Stage 5 · 19 · Isolated training build
The owner authorised a disposable debug certificate for training only and continued simulated alerts. No store uploads or release signing. GitHub Actions run 50742048849 initiated. Six phone tests, TypeScript, Expo export and native prebuild passed locally. Android training networking allows only the staging health and login routes. The app checks the dev project host and fictional tenant, locks when backgrounded and displays TRAINING. See docs/MASVS.md for gaps and docs/FIREBASE_STAGING.md for separate staging-only setup. Physical device sign-in remains unverified.

### Stage 5 · 20 · Compact training builds
Separate arm64-v8a and armeabi-v7a Android APKs with R8, resource shrinking and compressed bundle. CI verifies package ID, certificate and ABI before collecting byte counts. The 25 MB target concerns each installed download. Startup on a 3 GB phone and network usage over eight hours require hardware measurement. No image uploads or background polling enabled.

### Stage 5 · 21 · Desktop
Existing standalone PWA, USB receipt and scanner code and specimen print control retained. Added scoped A4 landscape report printing and docs/TRAINING_GUIDE.md. 83 web tests passed and the PWA generated its worker. Physical printers, scanner, 4 GB Windows target, shared-device locking, revocation and offline workflow remain unverified. No Tauri added.

### Stage 5 build verification and Stage 6 · 22 · Nigeria rehearsal
GitHub Actions 50742048849 verified the signed two-ABI training APK. Build 50742378785 produced individual 26,796,285 and 19,651,861 byte ARM64 and ARMv7 packages. ARM64 was above target. Compression follow-up 50743406811 started. No store upload or owner signing material. No physical phone verification.

Added hosting scripts and docs/HOSTING.md. Compose configuration parsed against pinned upstream. A local encrypted restore matched 67 tables. Probe lag 309 ms, database restore 582 ms, 100 SQL clients averaged 2.732 ms with zero failures. Unfinished work includes a separate full-stack deployment, Nigerian residency evidence, development export rehearsal and application load test. No host rented or live service accessed.

### Stage 6 · 22b · Nearby delivery prototype
Shared docs/LOCAL_SYNC.md before implementation. Three simulated endpoints used JOSE for signed and encrypted fixture messages. The rehearsal checked tampering, relaying without reading, duplicates, wrong facility, expired or revoked peers and competing drafts. Node test passed. This is a protocol experiment only. No real transport, durable peer directory or native build. Hardware tests with two Android phones and one iPhone still required. No provider account, Firebase or external message used.

### Stage 7 · 23 · Legacy demographic import
No spreadsheet import path found on main. Reused duplicate matching and added birth date and phone matching. Administrators can paste six tab-separated columns, review rejected rows, create marked records or link and undo associations. No clinical text imported, no automatic merging, no changes to existing clinical fields. 85 web and 72 backend tests, PWA build and disposable PostgreSQL rehearsal passed including permission, duplicate, link and undo checks. Browser walkthrough remains pending.

### Stage 7 · 24 · Appointments
Main had a database table and policies but no reception workflow. Added day and doctor limits, booking, moving, cancellation, missed visits and arrival through identity confirmation and the existing visit queue. Defaults are Monday–Friday and 20 per doctor per clinic per day, configurable in department settings. Neutral SMS preview only. No gateway provisioned. 85 web and 73 backend tests, PWA build and isolated booking, duplicate, move and cancellation replay passed. Arrival on two offline devices, clinic configuration walkthrough and delivery remain open.

### Training download
Run 50743406811 verified two compact signed APKs. ARM64 is 12,490,305 bytes and ARMv7 is 11,026,849 bytes. Download from https://github.com/Dibia-code/dibia-HMS/actions/runs/50743406811/artifacts/17413339668 before 4 January 2027. Follow docs/TRAINING_GUIDE.md. Do not publish. This build contains training sign-in, role menus, local sample vitals and a simulated alert. No native physical-device verification.

### Restricted remote access · design only
Proposed policy in docs/REMOTE_ACCESS.md. Legal review recorded in docs/SECURITY.md. Awaiting owner approval before building. No changes to access, location collection or application behaviour.

### Revised remote design
Owner requested rural location checks, full clinical access, registration consent and revocation, independent sensitive-result approval, 30-minute sessions with a five-minute idle lock, iPhone capture safeguards and ethics-controlled exports. Updated proposal awaiting approval. Patient notifications and dose responses are future requirements only. Training SMS stays simulated without charges or external delivery.

### Staff notifications · simulated
Urgent plays a bundled signal and persists a per-role flag until acknowledged. Action displays decision buttons. Info stays quiet. No FCM or SMS delivery. Android secure window flag retained throughout the activity. Six phone tests and three alert tests, TypeScript, Android export and npm audit passed. Device sound and capture behaviour remain unverified. No patient-app code added.

### Capture policy clarification
Protect all facility workspaces, records and credentials. Explicitly allow sharing the standalone public help view. Updated proposed iPhone policy. Seven phone tests, npm audit, type check and Android export passed. Real device checks remain open. Remote access still awaits approval.

### Stage 7 · 25 · Social welfare
Explicit admin-assigned welfare approval plus bill viewing required. Limit defaults to zero. One decision per visit, full or partial, with a reason kept in the audit log. Recomputed server balance must match. No offline self-approval. Waivers are separate from money received and cannot generate a credit. 85 web and 75 backend tests and PWA build passed. Disposable integration denied forged and repeated approvals and confirmed one audit record. The existing staging policy blocks staff access changes, so role assignment was tested in isolation.

### Stage 7 · 26 · Doctor levels
Facility administrators assign student, house officer, registrar or consultant and select actions requiring a registrar or consultant. Unassigned doctors default to draft only. A qualified doctor must review and sign the note after reassignment in Queue. Ward chart reading remains separate from ordering. 85 web and 76 backend tests and staff build passed. Isolated database verified student drafts and denials, house officer signing and senior-only prescribing. The fixture changed the same account level for test purposes. A handoff between two distinct clinicians, hardware and offline usability remain to verify. Before rollout, assign existing doctors their verified levels.

### Mobile build security follow-up
OSV flagged GHSA-rwwr-mcmf-whxp in the Expo Xcode tooling dependency tree. Pin plist 5.0.1 under simple-plist. Node 24 XML round-trip, eight phone tests, type check, Expo prebuild configuration and Android bundle export passed. No device install or iOS build claimed.

### Remote web revision
Remote work is still a proposal. An approved device inside the facility is required for web records and systems. The proposed app handoff does not transmit a patient ID or credentials. No remote features, research exports or patient-app screens were built.

### Stage 7 · 27 · Blood bank planning
No blood-bank workflow found on main. docs/BLOOD_BANK_PLAN.md is a proposal awaiting a senior blood-bank lead’s review. No module or database changes. The brief requires departmental review before implementation.

### Mobile directory design review alongside Stage 7
Open docs/mobile-design.html locally in a browser after downloading the file. Search fictional listings by area and service, filter by facility type and open sample fees. Staff entry illustrates the approved-device boundary. No patient workflows, live data, location access, remote access implementation, booking, production deployment or new APK. Lagos and fees are illustrative. A real directory needs facility permission to publish, an accountable editor and freshness checks. Keep queries local and avoid storing searches.
Chromium checked search, profile, fees, no matches, reset, staff explanation and horizontal fit at 320, 375, 412 and 1366 pixels. Phone TypeScript check and 7 unit tests passed. Native device installation remains unverified. Item 27 awaits senior departmental review. The merge awaits confirmation of the four deployment holds.

### Mobile training directory
Native entry before sign-in now supports local search, facility filters and sample service fees. Uses four fictional Lagos listings, no location, patient records or booking. Kept protected sign-in and the separate shareable guide. Added a Gradle universal build to avoid manual recombination. Nine tests, type check and Android bundle export passed. Device installation and physical capture testing outstanding.

### Supervised delegation rehearsal
Owner requested build-first training alongside mobile. /demo/rounds in demo builds only. Hospital policy starts disabled. One fictional ward case, three tasks, three reasons and one, four or eight hours. No re-delegation. Student drafts require a separate authorised signature. Routine lists can finish without senior review. No actual clinical authority, persistence, credentials, delegation across facilities or live shortcuts. Facility suspension cancels open grants. Production needs server-side identity, staff qualification and assignment rechecks, facility and branch scope, durable audit and expiry, offline revocation handling and local clinical governance review.
88 web tests passed. Chromium at 360 and 1366 px verified assignment by consultant, student submission and independent registrar signature. No production release.

### 27 · Blood bank exercise
Review sheet in docs/department-review/27-blood-bank.md. Interactive fictional choices and role handovers only. ℹ pass 89 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 28 · Mortuary exercise
Review sheet in docs/department-review/28-mortuary.md. Interactive fictional choices and role handovers only. ℹ pass 90 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 29 · Births, deaths and discharge exercise
Review sheet in docs/department-review/29-records.md. Interactive fictional choices and role handovers only. ℹ pass 91 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 30 · Imaging exercise
Review sheet in docs/department-review/30-imaging.md. Interactive fictional choices and role handovers only. ℹ pass 92 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 31 · Intensive care and special charts exercise
Review sheet in docs/department-review/31-charts.md. Interactive fictional choices and role handovers only. ℹ pass 93 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 32 · NHIA claims exercise
Review sheet in docs/department-review/32-nhia.md. Interactive fictional choices and role handovers only. ℹ pass 94 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 33 · Government statistics exercise
Review sheet in docs/department-review/33-statistics.md. Interactive fictional choices and role handovers only. ℹ pass 95 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 34 · Rota, leave and attendance exercise
Review sheet in docs/department-review/34-rota.md. Interactive fictional choices and role handovers only. ℹ pass 96 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 35 · Equipment and supplies exercise
Review sheet in docs/department-review/35-equipment.md. Interactive fictional choices and role handovers only. ℹ pass 97 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 36 · Incidents and complaints exercise
Review sheet in docs/department-review/36-incidents.md. Interactive fictional choices and role handovers only. ℹ pass 98 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 37 · Specialist forms exercise
Review sheet in docs/department-review/37-specialties.md. Interactive fictional choices and role handovers only. ℹ pass 99 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 38 · Help desk and training exercise
Review sheet in docs/department-review/38-support.md. Interactive fictional choices and role handovers only. ℹ pass 100 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### 39 · Facility data export exercise
Review sheet in docs/department-review/39-export.md. Interactive fictional choices and role handovers only. ℹ pass 101 in web tests. Outstanding — departmental review, production implementation and real-device verification.

### lock · Gate department records by branch and clinical approval with transactional audit
Separate authenticated endpoints and private SQL tables. Training uses a server-only flag and an unreviewed banner. Local disposable PostgreSQL confirmed lock, audit, revocation and isolation. Migration not applied to hosted databases. ℹ pass 3 across the current department test suite. Local use only until hosted deployment and verification.

### 27 · Track unit custody and independent blood issue checks
Records coded donor through recipient, with explicit screening and compatibility. No electronic lab interface, physical barcode verification or real transfusion approval. ℹ pass 5 across the current department test suite. Local use only until hosted deployment and verification.

### 28 · Track mortuary holds and witnessed release
Charges are reconciled against entered receipt and welfare references. Verification with the billing ledger and authorised custody personnel remains outstanding. ℹ pass 6 across the current department test suite. Local use only until hosted deployment and verification.

### 29 · Link birth records and sign discharge, referral and death summaries
Clinical summaries are printable. Statutory formats require local approval and are not issued. ℹ pass 7 across the current department test suite. Local use only until hosted deployment and verification.

### 30 · Schedule imaging, check safety and require critical acknowledgement
Private reference only. No diagnostic image analysis, archive upload or external alerting. Link to order entered manually. ℹ pass 8 across the current department test suite. Local use only until hosted deployment and verification.

### 31 · Record shift observations and cumulative fluid balance
Chart history retained. No validated neonatal or maternity scoring. ℹ pass 9 across the current department test suite. Local use only until hosted deployment and verification.

### 32 · Check NHIA enrolment and reconcile the claim lifecycle
Manual external evidence, tariff and remittance capture. No NHIA provider connectivity. ℹ pass 10 across the current department test suite. Local use only until hosted deployment and verification.

### 33 · Track monthly NHMIS entries and urgent surveillance separately
Manual indicator capture and corrections. Official current mappings and DHIS2 submission not verified. ℹ pass 11 across the current department test suite. Local use only until hosted deployment and verification.

### 34 · Schedule staff, approve leave cover and record attendance
Day shifts only. Coverage qualification is attested. No payroll. ℹ pass 12 across the current department test suite. Local use only until hosted deployment and verification.

### 35 · Track equipment repair, oxygen reserve and controlled supply release
Manual measurements, no connected telemetry. ℹ pass 13 across the current department test suite. Local use only until hosted deployment and verification.

### 36 · Restrict complaint investigations and record corrective actions
Manager intake and independent findings, no external messages. ℹ pass 14 across the current department test suite. Local use only until hosted deployment and verification.

### 37 · Separate eye, dental, dialysis and cancer observations from treatment authorisation
Drafts and independent review only, no treatment orders. ℹ pass 15 across the current department test suite. Local use only until hosted deployment and verification.

### 38 · Keep support tickets scoped and separate practice from real records
Ticket access limited to author and facility admin. Practice uses the existing browser sandbox. ℹ pass 16 across the current department test suite. Local use only until hosted deployment and verification.

### 39 · Prepare authorised facility archives with checksums and private attachments
Version 1 interactive export covers listed hospital tables and two object buckets. 64 MB ceiling. No large archive fallback built. No customer export attempted. ℹ pass 18 across the current department test suite. Local use only until hosted deployment and verification.

### 22 December 2026 · Evidence through PR #64
205 automated passes, zero skips or failures. Local Chromium opened all 13 department screens at two widths and verified fluid balance persistence. Temporary PostgreSQL ran 16 migrations and a two-hospital export isolation check. See [hospital evidence](HOSPITAL_EVIDENCE.md) for scope and gaps. The hosted rollout remains unverified. PR #1 remains open pending deployment holds.

### 24 December 2026 · Item 37 physiotherapy
Added the missing physiotherapy observation form under the specialist review lock. Existing nurse and doctor roles can draft. A different senior doctor reviews. No separate physiotherapist permission or treatment authorisation added. Local Chromium saved and reopened fictional data at 375 and 1366 pixels. All 206 automated checks passed (95 backend, 101 web, 9 phone, 1 relay), both web builds and phone type checking passed. Clinical review and hosted verification remain outstanding.

### 24 December 2026 · Walk-in lab and results
PRs #67–70 align reception and lab names, add staff suggestions with manual entry, simplify outside slips, number X-rays, distinguish work in progress from result entry and add Back navigation. The local reader was missing its tenant ID, which hid saved orders. The follow-up passes the signed-in hospital to the existing permission check. Isolation tests cover mismatched tenants, denied access and another branch.

213 tests passed (95 backend, 108 web, 9 phone and 1 relay). Staff and demo builds and phone type checks passed. Local Chromium at 375 and 1366 pixels showed 33 sample orders and 14 staff options, saved and reopened a draft comment, created a walk-in chest X-ray request without diagnosis, generated its number and returned from departments. No hosted patient accounts, live changes or handset verification. Patient app claiming remains a separate requirement.

### 24 December 2026 · Workflow and laboratory review
- #72 separates ESR from the default FBC, removes the parasite prompt from morphology, labels RBC and WBC explicitly, keeps basophils and adds six optional indices. Existing orders and facility-specific panels are preserved. No price or reference interval was assigned to the new indices.
- #73 suggests referring facilities from permitted local referral history and distinguishes nil recorded from an explicit check. #74 adds contact ownership, an exception and a follow-up list. #75 offers same-session, in-memory registration drafts. These are not power-loss protection.
- #76 updates staff and console styling, phone directory presentation, sidebar search and lab worklist shortcuts. Local tests passed 95 backend, 114 staff web, 9 phone, 1 relay. Console, staff and browser demo builds and phone type check passed. Local Chromium at 375 and 1366 pixels tested fictional FBC data entry and switching layouts. No physical device or live provider check.
- [One app proposal](ONE_APP.md) covers identity verification, independent providers and remaining work. No patient account activation or external sharing was implemented. No production switch.

### Department desks and authorised referrals
PR #78 adds individual queues, next actions, ID lookup and suggested references across departments 27–39. Browser checks opened every desk, saved and reloaded a fluid chart at 375 and 1366 pixels. The follow-up adds an authenticated, private referral workflow with no enabled routes by default. See [referrals](REFERRALS.md) for the independent-provider and patient-app handoff.

Local runs passed 98 backend, 116 web, 9 phone and 1 relay tests. All migrations including the referral migration ran in temporary PostgreSQL. The two-facility exercise tested signing, isolation, recipient confirmation, expiry, withdrawal, audit and export scoping. The browser rehearsal passed at both widths. No hosted migrations, real exchange, clinical sign-off or physical phone tests.

### 24 December 2026 · Staff worklists
PR #79 contains the referral handoff. The subsequent finder searches only the current queue, consultation and round list, nursing shift, surgery list or dispensing queue. No patient search is sent to another facility. Matching leaves the main worklist intact.

226 local tests passed (98 backend, 118 web, 9 phone and 1 relay). Web builds and phone type checking passed. Chromium checked queue, reception, cashier, consultations, surgery, dispensing, nursing, inventory, reports and referrals at 375 and 1366 pixels. All ten opened within each viewport. Queue search moved focus to the chosen visit at both widths. These are layout and workflow samples, not department sign-off.

### Consultation, Mortuary and signed letters
PR #81 restores the browser demo doctor's default grade, respects explicit policy, prioritises emergencies and makes allergy entry expandable. PR #82 adds a Mortuary menu link, physical tag intake and a hold queue under existing permissions. The signed-letter follow-up also corrects stale department headings and opens Mortuary intake directly.

232 local tests passed (98 backend, 124 staff web, 9 phone, 1 relay). Phone type checks and both web builds passed. In Chromium at 375 and 1366 pixels, opened Mortuary, signed fictional referral consultations and checked the private treatment plan stayed out of the preview. Exercised fictional facility handoff through withdrawal. The first PDF was blank because the exchange print rule hid the page. After correcting the print rule, both sample referrals rendered as one A4 page with no surrounding worklist. Discharge content has unit coverage. No physical printer, live departments, real transfers or real patient data were used. A printed letter does not authorise electronic access.

### Staff and emergency referral rehearsal
PR #84 limits the allergy panel width. PR #85 adds Mortuary Attendant to the staff roles and browser demo. The SQL migration is pending. Activate hosted training only after migration and roster provisioning. PR #86 adds optional fictional signatures for consultation and document rehearsal. Saved marks are per tab and demo actor. Production signature storage needs private authenticated enrolment, revocation and signed document integrity. PR #87 simulates capacity and appointment responses within one browser. No live bed feed, real reservation, external message, money, location or Maps verification. See patient-app.md.

The dictation follow-up adds optional onset sorting with undo and stops local listening on page hide. Ambient AI and wake words remain design only. Local suite passed 239 tests (100 backend, 129 web, 9 phone and 1 relay), both web builds and phone type checks. Chromium rehearsals covered expanded allergy controls at 375, 1024 and 1612 pixels, attendant entry, drawing and reusing fictional signatures, and incoming alerts. No real patient data, production deployment or hosted migration.
