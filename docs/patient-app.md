# Patient app: what it must show (requirements collected so far)

Session one has a fictional web and phone rehearsal and a disabled personal API. Live enrolment remains pending. `ROLE-MODULE-AUDIT.md` lists a future *Patient Portal* role. This file collects everything decided while building the staff app that has to show up on the patient side, so whoever builds it (person or AI) does not miss it. Add to it whenever a staff feature has a patient-facing side.

Read `CLAUDE.md` first (stack, data layer, data-sharing rule).

## Non-negotiable rules

- **Data-sharing rule** (`hms-app/src/lib/consultationRecord.js`, tests in `hms-app/tests/consultationRecord.test.js`): history of presenting complaint (HPC) and treatment plan stay **private to the facility**. Anything that leaves the facility (patient app, cross-facility summary, FHIR export, referral) goes through `crossFacilitySummary(note)`, not raw notes.
- **#21 decision (owner, Dec 2026)**: the cross-facility / patient summary may also carry **charts (vitals and observations)** and **current medicines** for chronic care. HPC and plan still private. Hospitals agree to this in the terms of service.
- A patient sees **only their own** records (tenant-scoped, patient identity only). Parents/guardians see a child's record through an explicit link (status only in the disabled API).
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

## Lab results: who releases them to the patient (owner decision, 16 Dec 2026)

The system has to fit how Nigerian facilities actually work: many labs hand results straight to the patient (for example a quick screen before blood donation), while in hospitals the doctor often wants to see a result first.

- **Routine results go to the patient as soon as the lab releases them**: e.g. malaria parasite/RDT, Widal (typhoid), FBC/PCV, urinalysis, blood sugar, blood group, stool microscopy. Each facility can edit this list.
- **Sensitive results need counselling first**: e.g. HIV, hepatitis B/C, VDRL/syphilis, histology/cytology, tumour markers, genetic tests. Each facility can edit this list.
  - **Requested by a doctor at the facility**: withheld from the patient. The doctor gets a notification when it is ready and chooses **Send to patient** or **Call patient back for counselling** (then sends after counselling).
  - **Lab walk-in or outside referral (no doctor here)**: the lab scientist gets a **Send to patient** button that first asks them to counsel the patient. They can confirm counselling was done or skip it with a reason. Both are recorded in the audit log.
- **Critical values** (e.g. very high potassium, very low haemoglobin): the requesting doctor (or the lab's duty contact) is alerted urgently whatever the release rule.
- Every release (automatic or manual), hold and counselling step is audit-logged with who and when.
- Links to the staff side: lab release is `repo.updateDiagnostic` / Diagnostics worklist (`features/diagnostics/`); walk-ins are `repo.registerLabWalkIn`. Not built yet.

## Next action, always (owner decision, 16 Dec 2026)

Every patient screen ends with **what to do next**, in plain words, so the patient is never left wondering:
- Where to go now (cashier, pharmacy, lab, ward, home) and why (the same facts as the queue `statusNote`).
- Medicines to collect: where, and the price where known; if out of stock at this facility, which nearby facility has it and at what price (needs a pharmacy network; later).
- Tests or referrals: which facility can do it and the price where known.
- Reminders once they have it: medicine times and refills, follow-up appointments, a child's next weigh-in or immunisation.
- **Later, noted so it is not forgotten: home delivery of medicines** (ordered from the app to the patient's address). Needs agreements with pharmacies/facilities and delivery partners; do not build until those exist.

## Design notes for the patient app

- Offline-first like the staff app (patients in Nigeria often have patchy data); low-end Android first; works at 360px.
- Plain English first; plan for Pidgin, Igbo, Yoruba and Hausa.
- Charts for patients show the **answer first** (value, date, a plain sentence), graph second, the same as the staff charts.
- Don't show staff-only alarms (NEWS2 escalation, partograph action line, interaction overrides). Those are for clinicians.
- Notifications: results ready, bill ready, medicine refill, appointment, child's next weigh-in or immunisation.

## Open questions for the owner

- Guardian access for children and for adults who need a carer.
- Whether the patient can download or share their summary with another facility themselves.

## Patient app requirements only · future work

- Show registration consent, all staff with access and each remote view or change, including clinician, time, facility and purpose. Notify the patient on remote access and by default on every remote change. Show optional doctor messages only after sign-in. Keep lock-screen text generic.
- Permit individual revocation after warning how care may be affected. Show confirmation, a contact route and any subsequent staff request for reinstatement. No per-session approval prompt. Sensitive-result approvals belong to the doctor and facility administrator.
- For each scheduled medicine dose provide **Taken** and **Not taken** buttons. Record scheduled and actual response times, allow correction with history and distinguish unanswered from not taken. Deduplicate retries. These are patient reports and cannot sign a staff drug round.
- Patient notifications and these buttons belong only to the patient app. No patient-facing implementation in the staff project.

### Claiming a walk-in registration
Use the same Dibia ID across reception and laboratory encounters. Let the patient claim the record in the app after identity verification. Handle shared family phones and missing numbers through assisted verification. Never use a name, number or Dibia ID alone as proof of identity. No automatic password creation at intake.

## Emergency care and referrals for the shared app

Allow emergency search without a login. Keep a prominent emergency call option throughout. Offer accident, fall, pain with optional body area, pregnancy emergency, other and unsure. These are search aids. Never infer a diagnosis, exclude urgent help, or require a questionnaire. Filter by staffed capability, distance, transport time and recent reports. Show full, stale and unknown facilities with phone fallback. A vacancy is never a reservation. Show who accepted the handoff and when, alternative facilities and the number to call if no response. Never delay assessment, stabilisation or transfer for app registration, location permission, booking, deposit or proof of payment.

Require facility address and emergency entrance pin. Match to Google Maps place and coordinates with facility confirmation and independent verification of identity, licence, contact number and entrance before publishing. A map match alone does not verify a hospital. Route directions to the entrance. Never include symptoms or patient identity in maps queries. No paid Maps integration without approval.

Managers set service prices, optional deposits and named shift delegates. Nurses or receiving clinicians report staffed capacity per service and confirm acceptance. Delegated reception may update counts. Log every change, expire reports after ten minutes or earlier on disconnection, and reserve against concurrent requests atomically. Show timestamp and fee scope. Only provider-verified transfers update hospital accounts. Never require a deposit for emergency care. Training money is simulated and marked TEST.

Offer secure incoming alerts with acknowledgement, escalation and cancellation. After selecting a verified receiving team, offer optional time-limited location sharing for this journey only. Show recipient, expiry, estimated arrival and Stop sharing. Stop on arrival, withdrawal, diversion or timeout. Restrict access to assigned receiving staff and discard location history. Permit manual ETA without GPS.

For routine referrals let the doctor propose an appointment or the patient select one later. Require patient confirmation with a conflict-safe slot hold. Support in-person confirmation, phone confirmation and printed details when the app is absent. Record patient response, channel, operator and time. A proposal is not confirmed care. Reuse the authorised referral protocol in docs/REFERRALS.md. A capacity report or printed letter grants no access to clinical records.

## Session one integration and review register

- Build the web app with VITE_HMS_DEMO_MODE=true and open /demo/care. Use the displayed fictional challenge and 12 April 1988. Review the facility, accept or decline, and open Today. The browser reads the local demo hospital and applies the shared Cashier calculation. Native training uses a fixture. The QR and contact check are simulated. Keep this origin separate from real staff storage. Never enter actual identifiers.
- The Work entry keeps Console authentication separate. Configure only a reviewed Console origin. Platform privileges grant no personal session. The production personal client still needs the central identity service, secure recovery, token renewal and revocation, and separate storage. Never connect the training client to a live issuer.
- Keep CARE_ENABLED and VITE_CARE_ENABLED off. The API requires CARE_ISSUER and CARE_PUBLIC_KEY. POST /care/me uses an RS256 personal bearer with verified contact, personal workspace and dibia-personal audience. Use register, pair, account, accept, home and withdraw operations. The real pairing direction differs from the rehearsal. The member shows a single-use code to authorised Reception staff. POST /care/reception records the in-person evidence reference against an existing branch record. The member explicitly accepts within ten minutes. A number, shared phone, payment or QR alone confers no access.
- Only adult self links expose visit dates, statuses, current cashier balance and receipt summaries. Verified guardian links expire within 90 days and by majority and expose current status only. Adult proxies, disputes, safeguarding, full document requests, patient-facing access history and clinical release workflows remain open. No clinical notes are projected.
- Test from the repository root with node --test backend/test/personal-care.test.js and node backend/test/care-postgres.mjs with temporary @electric-sql/pglite 0.6.4 available in the backend. The latter creates an in-memory database. Never use a hospital database.

### Open release decisions

Review weekly and before enabling a service. Record owner, evidence, jurisdiction, date and expiry. The supplied Nigeria register is research, with all approvals outstanding.

- 01–10, privacy officer and counsel. Review legal bases, sensitive data conditions, DPIA, registrations, processor contracts, locations, incident response and rights handling.
- 11–20, clinical governance and privacy. Verify licences, consent, guardian authority, chart reconciliation, correction, retention and referral withdrawal. Keep emergency help independent of registration and payment.
- 21–27, service leads and finance. Hold dispensing, automatic lab release, insurance decisions, wallet custody and payments pending approval. Verify provider settlement before changing queues.
- Central security team. Reconcile the supplied HMS audit with current staff sync, workstation isolation, support access and remote-access controls. Review identity proofing, lost devices, audit retention, access revocation, dependency provenance and release settings independently before production.
- Product. Sequence booking and follow-up, released results, medicines, discharge guidance, itemised bills, prevention and family goals. Coordinate capacity and referral integration with central HMS. Never interpret reported capacity as acceptance.

### Private rehearsal before launch

The first-person sample is independent of the local HMS enrolment exercise. My Dibia Card has optional original textile-inspired patterns. The choice lasts until sign-out, is unrelated to clinical demographics, and is absent from the QR and chart. Seek cultural review of names and patterns before launch.

Build with VITE_HMS_DEMO_MODE=true in hms-app. From the repository root run python3 demo-site/package-pilot.py hms-app/dist /tmp/Dibia-pilot.zip. The static pilot uses fictional records only. It makes no real payments, sends no invitations and provides no real identity assurance.

Cloudflare review on 27 December 2026. [Static requests](https://developers.cloudflare.com/pages/functions/pricing/) are free. [Dashboard uploads](https://developers.cloudflare.com/pages/get-started/direct-upload/) allow 1,000 files up to 25 MiB each. No Functions required. [Terms](https://www.cloudflare.com/terms/) restrict card data and protected health information. Do not collect real data. Confirm account limits and terms before use. [Preview access](https://developers.cloudflare.com/pages/configuration/preview-deployments/) does not protect the production hostname or custom domains. Use a dedicated isolated origin. Require Access on every hostname, verify anonymous denial and test allowlisted access before circulating a URL. Check /api/health returns 404 after authentication. Remove test access after the pilot. Offline cached assets can remain after access expires.

A separate controlled integration test still needs the central identity provider, two authenticated sessions, temporary test storage and a named staff reviewer. Verify wrong-account denial, consent, withdrawal, stale sessions and guardian expiry before any real-world use.

### Arrival and same-day card issue

The TEST journey on My Dibia Card simulates proximity and a desk scan. It uses fictional stock in one browser. No GPS, background notifications, live enrolment or cross-device sync. A confirmed arrival request expires after 15 minutes and can be withdrawn. Reception verifies identity before normal check-in. Emergency care proceeds independently. Training Reception can issue stock after routine registration or identity confirmation.

For rollout, supply facilities with prepaid batches of unnamed cards. Scan once against the confirmed record. Use an opaque random identifier with no personal data. Atomically check branch stock, prevent double assignment, audit issuance and revoke lost cards before replacement. Keep the same Dibia number. Defer activation if offline until the server confirms. Personalised delivery is optional. Allow immediate registration without a phone and verify ownership separately before enabling account access. Possession alone grants no chart access.

Keep proximity reminders opt-in, processed on device for selected facilities, with generic previews and a manual alternative. Only an explicit tap sends a request. Never infer attendance, queue position or payment from proximity.

### Personal records in Explore my day

The fictional profile groups visits, released lab results and prescription history by visit date and facility. Tap the review or prescriber row to open the source visit. Bills and receipts have separate filters. A prescription does not confirm dispensing or current use.

For a connected account the server must scope each list and source visit to the signed-in person or an active grant for that specific purpose. Withhold unreleased results and restricted notes. A result grant alone must never expose the entire visit. The sample data is only for the fictional profile.

### TEST telemedicine follow-up
From Explore my day choose Video, phone or another time. Review the fictional Oji follow-up in WAT. Confirmation replaces the single session booking, including in visit history. Cancellation restores the original proposal. The waiting room uses no media, messaging or recording. No money moves.

Before clinical use, require verified participants, jurisdiction and licence checks, consent, a private authenticated room, emergency and disconnection plans, and a server reservation against doctor and facility schedules with conflict protection. Confirm fees with the provider. No hospital database change is included here.
