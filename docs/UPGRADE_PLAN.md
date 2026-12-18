# DIBIA HMS: FULL BRIEF (v2, 19 December 2026)

You are the senior engineer on Dibia HMS, an offline-first hospital system for Nigerian hospitals. Next target: a 90-day outpatient pilot at a teaching hospital of 350 to 400 beds, beside its current system.

I am posting this once. Work through every stage in order without waiting, except at the stop points. This replaces earlier briefs. Keep any work already finished. The flaws were seen on the demo (dibia-hms-demo.vercel.app/demo) on 17 December 2026. Check whether each is already fixed before changing anything.

## BEFORE ANYTHING ELSE
1. **Supabase.** Use the Supabase connection and the environment variables only for the development project `dibia-hms-dev` (London, eu-west-2). It holds made-up data only. Never read, change, pause or delete `dibia-hms-db` or any other project. Never print keys, passwords or connection strings in the chat, logs, code or commits.
2. **Other Codex chats** are also working on this repo. Before you merge into main, check their open branches and pull requests so the merge does not break them. After merging, write `docs/MERGE_NOTES.md` saying what changed, any new folder layout, the demo mode setting, and what other branches must do to update. Then tell me the merge is done.
3. **One branch.** After the merge there is one branch: main. Main already has its own demo; keep it, and combine it with the demo from the demo branch so nothing from either is lost. Build two sites from main: the real app with demo mode off, and the demo site with demo mode on, using sample data stored in the browser, guest sign-in and the role switcher, working exactly as the demo branch does today. Point the existing demo link's deployment at main with demo mode on, check the link still works, then tell me the demo branch can be retired. Do not delete it yourself.

## FIRST ACTION
Save this whole brief, word for word, in the repo as `docs/UPGRADE_PLAN.md`. Keep a checklist in `docs/UPGRADE_PROGRESS.md` and update it after every item. If the chat stops, I will only say "continue": read both files and carry on.

## YOUR WORKSPACE
- You run in Codex cloud, environment `dibia-HMS`, repo `Dibia-code/dibia-HMS`. Internet is limited to package managers. If you need another domain, tell me which and why.
- The environment variables DATABASE_URL, SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY and SUPABASE_SECRET_KEY point to `dibia-hms-dev`. Before any backend test, apply the repo's database migrations to `dibia-hms-dev` and report the result. If migrations are missing or unclear, say so and stop backend work only.
- If you cannot see the other branch, push tags, merge or build an app, never pretend it was done. Do what you can on a branch, open a pull request, and tell me in plain words exactly what to press or add. Use GitHub Actions for builds you cannot run.

## RULES
1. Read CLAUDE.md, AGENTS.md and any other rules file first. If this brief conflicts with them, follow them and note the conflict.
2. Do not rewrite working modules or change the design. One item per commit.
3. Each fix needs a test that fails before and passes after. Never mark an item done without the test output.
4. Write each safety rule once, in shared code used by the demo, apps and server.
5. Keep clinical limits in settings. My numbers are starting points and need a consultant's sign-off.
6. Log every override with user, time and reason.
7. Made-up patients only. No passwords, keys or patient data in the repo.
8. Leave the nationwide patient app out of this job.

## STOP AND ASK ME ONLY IF
- a merge or deployment would change a site real users are on
- a database change would delete or overwrite data outside `dibia-hms-dev`
- live payment keys or real money are involved
- the branches have different rules for patient data, sign-in or money and you cannot tell which is right
- you need a password, key, paid account, certificate or server
Otherwise choose the safer option, record it and continue.

## SECURITY CHECKS ON EVERY PULL REQUEST
Set up before changing code. Nothing merges with a high or critical problem open.
- CodeRabbit reviews each pull request. If full reviews are not on our plan, use its command-line tool. Fix critical and major findings, or write why not. Never accept a change to clinical or money rules without a test.
- GitHub Actions scans: Gitleaks (leaked keys), OSV-Scanner (unsafe packages), Semgrep (unsafe code).
- Before adding a package, confirm it exists, is the official one and is maintained. Lock versions.
- Write tests that: each role is refused on the server for what it must not do; changing an ID never opens another patient or hospital; repeated wrong passwords are slowed then locked; uploads accept only safe types and sizes; typed text cannot run as code or a database command; errors and logs never show patient details, passwords or keys.
- Keep `docs/SECURITY.md`: what is protected, how, and what is open. Record that an independent security test by a person is needed before real patient data goes in.

## STAGE 1: JOIN THE DEMO TO MAIN
The demo is not merged into main, and they differ.
1. Find and record the branch the demo link is deployed from.
2. Compare it with main: commits on each side, what exists on one side only, files that conflict. Include main's own demo.
3. Check what deploys automatically when main changes.
4. Tag both as `before-merge-main` and `before-merge-demo` and push the tags.
5. Create `integration/demo-into-main` from main and merge the demo into it.
6. Resolve conflicts one by one. Screens and workflow: prefer the demo. Sign-in, permissions, server, database, payments, syncing: prefer main.
7. Add a demo mode setting, OFF by default, and set up the two sites as in "One branch" above.
8. List every demo module and whether it has a real server and database behind it. The demo keeps data in the browser, so merged screens are not yet real. Save the table and show it to me.
9. Merge into main, write `docs/MERGE_NOTES.md`, and tell me.

I approve merging into main if all tests pass, the app builds, demo mode is off by default, the demo link still works, other open branches have been checked, and no stop point applies.

## STAGE 2: PATIENT SAFETY

### 1. Allergies ignored (critical)
"Severe penicillin allergy: anaphylaxis in 2019" was typed in clerking. The banner still said "Allergies not recorded", and amoxicillin was prescribed and dispensed with no warning. The pharmacy check works only when the allergy is already on the patient's record.
- One allergy list per patient (substance, class, reaction, severity, who, when), used by reception, nursing, clerking, ward and pharmacy.
- In clerking, use a picker plus notes. Keep drug history separate.
- Three states: Not recorded, No known allergies, or the list. Block the "I reviewed allergies" tick while Not recorded.
- Check at prescribing, dispensing, ward drug rounds and counter sales linked to a patient.
- Match generic name and class so brands are caught. Penicillin must catch amoxicillin, ampicillin, co-amoxiclav and cloxacillin, and warn on cephalosporins.
- Severe: block, with a senior override and reason. Mild: warn.
- Recheck active prescriptions when an allergy is added.
- Show drug interaction warnings to the doctor too.
- List old free-text allergies for staff review. Never convert them silently.

Passes when the same steps are stopped at prescribing and at dispensing.

### 2. Impossible vitals saved (critical)
BP 80/120, pulse 800 and 3.8 °C were accepted.

Set limits by age group. Adult starting points:
- Temperature: block below 25 or above 45; confirm below 34 or above 41
- Pulse: block above 350; confirm below 40 or above 180
- Respiration: block above 120; confirm below 8 or above 40
- SpO2: block above 100; confirm below 85
- BP: block if diastolic equals or exceeds systolic, or systolic above 300; confirm systolic below 80 or above 220

Abnormal but believable values save and are flagged to the doctor. Nurses can correct a reading after handover, with the original kept. Do not apply NEWS2 under age 16 or in pregnancy. A real emergency reading must still save after confirmation.

### 3. Critical lab results (critical)
Haemoglobin 3.0 showed only "L" at entry. Check what happens at release.
- Critical limits per test, editable by the head of laboratory. Start with haemoglobin below 7.0 g/dL.
- Red flag, repeat-test prompt, and an alert on the doctor's screen and ward list.
- Record who was told, by whom and when. Escalate after 30 minutes without acknowledgement (adjustable).

### 4. Raised BP called normal (high)
142/88, 156/96 and 160/98 were treated as normal. For adults use ISH 2020: normal below 130/85; high-normal 130-139 or 85-89; grade 1 140-159 or 90-99; grade 2 160/100 and above. In pregnancy, flag 160/110 and above as urgent.

## STAGE 3: MONEY AND DAILY WORK

### 5. Blood count form (high)
All 22 fields were compulsory and some normal ranges read "< 0". Require only haemoglobin or PCV, white cells and platelets. Put immature cells in a collapsed Manual film section. Show "0", not "< 0". Warn if a differential does not total about 100%. Check every other test form.

### 6. Missing fees (high)
A visit marked "Not assigned" had no ₦3,000 consultation fee or ₦500 levy, while the doctor's page said "General outpatient". Check whether this is only sample data. If real: one department per visit, shown the same everywhere, with the fee and levy added when the visit opens. Add a daily list of visits with no consultation charge.

### 7. Pay before service (medium)
Pharmacy has this setting. The lab took a sample with ₦6,500 owing. Add it for lab and imaging, per department. Emergencies and approved credit always go through.

### 8. Reports disagree (high)
Same day: dashboard ₦18,470 net; Reports ₦12,440 plus ₦1,090 walk-in. The second branch seemed to be left out. Use one shared calculation, the same branch filter and a label saying what is included. Test that they match.

### 9. Small fixes
Garbled "Â·" in the activity feed. Receipt must show amount tendered and change. Always show Lagos time. Date box covers text in the nursing note at about 1040 px wide. Offer the labour chart only to pregnant patients.

## STAGE 4: MAKE IT REAL

### 10. Server for every module (critical)
Use the Stage 1 table. Build what is missing in this order: registration, queue, triage, consultation, lab, pharmacy, cashier, insurance claims, then wards and surgery. Enforce permissions on the server. One hospital must never see another's data. Audit every view and change of a patient record.

### 11. Syncing (critical)
Offline work goes up when the connection returns, in order, nothing lost or duplicated. When devices conflict, keep both entries and ask. No duplicate receipt numbers or double-dispensed stock. Show "All saved to server" or "7 waiting to send". Passes when two devices edit the same patient offline, reconnect and match.

### 12. Automatic payments (high)
Cashiers now check transfers by hand. Build a provider interface: Paystack first, Flutterwave second.
- One-time transfer account for the exact bill, shown on screen, on the bill and by SMS, with expiry.
- Server receives the webhook, checks its signature using current provider docs, calls the verify endpoint, and matches reference, amount and currency.
- Process each payment once. Never trust "paid" from a browser or app.
- When paid: update the bill, send the receipt, release the test or medicine.
- Handle underpaid, overpaid, late, expired, reversed and refunded.
- If offline: "Awaiting confirmation", recheck automatically. Manual confirmation needs a supervisor, a reason and a flag on the daily report.
- Each hospital uses its own merchant account. Patient money never passes through Dibia. Secret keys stay on the server.
- Show "paid" and "settled" separately, with a daily report of differences.
- Test keys only.

### 13. Privacy policy (high)
It names no company, host or contact. Draft one naming i.ebbing Ltd, hosting location, service providers, rights under the Nigeria Data Protection Act 2023, retention and breach reporting. The live database is currently in Supabase us-west-2 (Oregon, USA), not Europe as earlier documents said; state the real location until it moves (item 22). Mark it "for lawyer review".

## STAGE 5: BUILD THE APPS

### 14. Which app where
Phones and tablets: new React Native app with Expo. Hospital computers: the existing web app, made installable. Use Tauri only if printers or scanners cannot work otherwise, and explain first. Keep rules, types, permissions and syncing in one shared package.

### 15. Phone scope
- Nurse: triage, observations, drug rounds, notes, handover.
- Doctor: worklist, summary, clerking, prescribing, orders, results, ward rounds.
- Lab: specimen collection with barcode.
- Reception: emergency arrival, patient search.
- Managers: approvals, alerts.

Cashier, stock, reports, staff and settings stay on computers.

### 16. Setup
Expo SDK 58 (59 is in beta), TypeScript, Android first, ready for iPhone. Expo Go is only for viewing screens: Android push, the encrypted database and Bluetooth need a development build. Give me an APK to install early in this stage.

### 17. Offline first
- Every screen reads and writes the phone's own database. Nothing waits for the internet.
- Save each field as typed. Unsent work survives a restart and uploads by itself.
- Send only changes, compressed.
- Keep only the patients that staff member is working with. Clear others after a set time, never unsent work.
- Allergy, BP and drug checks work offline. Say so if their data is out of date.
- Offline sign-in only for staff who used that phone before, with a time limit.
- Show sync status and last sync time. Mark payment confirmation, sharing with other hospitals and device approval as "needs connection".
- Devices in the same facility also sync with each other without internet (item 22b).

### 18. Notifications
Firebase Cloud Messaging only: no patient data, database, storage or analytics in Firebase. Send from our server, with its key never in the app or repo. Never include a name, result or diagnosis: use "Critical result waiting. Open Dibia." Send for critical results, admissions, handovers, overdue observations or drugs, approvals and confirmed payments. Without internet, deliver alerts between devices over item 22b as local notifications. Critical results must also stay on the worklist until acknowledged. Remove the token at sign-out and when a device is revoked.

### 19. Security
- Encrypt the whole database with SQLCipher, with a random key per phone in secure storage.
- Lock when inactive. Open with PIN, fingerprint or face. Short-lived tokens in secure storage only.
- HTTPS everywhere. Trust only the Dibia server certificate received at device approval.
- A revoked phone wipes itself on next connection, and locks if offline too long.
- No cloud backup. No screenshots on patient screens. Hide content in the app switcher. Limit use on rooted phones.
- No secrets in the app. Ask only for camera, notification, fingerprint, Bluetooth and nearby-devices permissions.
- Update with signed builds only, no over-the-air code yet.
- Check against OWASP MASVS and report each gap.

### 20. Keep it light
Targets, with real figures reported: download 25 MB or less; opens in 3 seconds on a 3 GB phone; 5 MB or less of data per 8-hour shift without images; Android 9 and above if SDK 58 allows. Build per processor type with R8 and unused resources removed. No heavy interface, chart or animation libraries. Compress photos and send on Wi-Fi by default. No constant background work or location tracking. Justify every package added.

### 21. Computer app
Installs from Chrome and Edge on Windows 10 and 11, 4 GB memory, 1366 x 768. Same offline, locking and device approval rules. State what a browser cannot protect as well as the phone, and that a browser cannot join item 22b. Print 80 mm receipts, A4 reports and specimen labels. Support USB scanners.

Stage passes when, on one computer and one phone, a patient is seen offline, the phone is switched off mid-form, both reconnect, nothing is lost or duplicated, and a revoked phone wipes itself. Deliver the APK, computer install steps and a one-page staff guide. I keep the signing keys.

## STAGE 6: HOSTING AND WORKING WITHOUT INTERNET

### 22. Hosting in Nigeria (build now, switch on later)
The live database must leave Oregon before real patient data goes in. Main hosting will be rented Nigerian cloud or colocation, not a server inside each hospital. Do not rent anything; prepare everything so I only choose a provider and press go.
- Keep the Supabase stack. Package self-hosted Supabase (database, auth, storage, API) plus our backend so it installs on any Linux servers with one command. Provider-neutral: no lock-in to one host.
- Three copies, in three different Nigerian locations: the main server; a live mirror; encrypted snapshots. Write the mirror and backup jobs and a monthly restore test that records the time taken.
- Note for AWS Lagos Local Zone, if chosen: EBS snapshots are stored in the parent region abroad and RDS and S3 are not offered there, so backups must go to our own Nigerian storage, not AWS's built-in snapshots.
- Host, region and copy locations are settings, so any hospital, LGA or state can be served.
- Write a step-by-step move plan from `dibia-hms-db` to the new hosting, without touching `dibia-hms-db`, and rehearse it using `dibia-hms-dev` only. I will run the real move myself.
- Write `docs/HOSTING.md`: what to rent (sizes), the three locations, costs to ask providers about, and the move plan.
Passes when, on test servers or containers: the one-command install works; the mirror follows the main within a minute; a snapshot restores fully and the time is recorded; 100 users work at once with response times reported; and the move rehearsal completes with every record matching.

### 22b. Devices working together without internet
Phones, tablets and laptops in one facility must keep sharing work when the internet is down, seamlessly, even where there is no Wi-Fi.
- Use local Wi-Fi when available (any router or a phone hotspot, with no internet needed) and Bluetooth when not. Switch automatically to the better path, or use both at once when allowed. Each device can relay for others to cover a building.
- Only devices approved for that facility can join. Encrypt everything between devices. Lost or revoked devices are refused.
- Send text records first (notes, vitals, orders, results, alerts). Images wait for Wi-Fi or the internet.
- Merge with the same conflict rules as item 11. When the internet returns, everything syncs to the main server once, with no duplicates.
- Apps only. Report what Android and iPhone limit (background running, permissions, range), and design around it.
- First write a one-page design and show it to me, then build a prototype on two Android phones and one iPhone.
Passes when, with no internet and no Wi-Fi: a nurse records vitals on one phone and they reach the doctor's phone over Bluetooth within a minute; then the same over a phone hotspot; then both phones reconnect to the internet and the main server holds one correct copy.

## STAGE 7: WHAT IS STILL MISSING
Not seen in the demo. Check main first. Build in this order, finishing one before the next, with the same safety, security, offline and audit rules.

### A. For the outpatient pilot
23. **Old records import.** From a spreadsheet or old system export. Trial run first. Suggest duplicates by name, birth date and phone; a person decides, and merges can be undone. Report rejected rows. Mark imported entries.
24. **Appointments.** Clinics, days, doctors, limits. Book, move, cancel, missed. Arrivals join the queue. SMS never names the clinic or illness.
25. **Waivers.** Social welfare approves full or part waivers with reason and limit, shown separately in reports.
26. **Doctor levels.** Student, house officer, registrar, consultant. Students only draft until a qualified doctor signs. They cannot prescribe, order or discharge. Set which actions need a senior.

### B. For the whole hospital
27. **Blood bank.** Donors, donations, groups, screening, barcoded units, storage, expiry. Request, crossmatch, reserve, issue. Two staff confirm at issue and bedside. Block unscreened, reactive, expired or incompatible units. Emergency release needs a senior and reason. Record reactions and trace donor to patient.
28. **Mortuary.** Receive from ward, emergency or outside, recording time, who brought and who received. Barcoded tag, storage place, belongings, every movement. Link to confirmation of death and medical certificate of cause. Support unknown persons. Police or coroner hold blocks release. Post-mortem request and result. Daily charges and waivers. Release needs collector's identity, written authority, bill settled or waived, and two staff confirming the tag. Restrict access.
29. **Births, deaths, discharge.** Mother-baby link, death record, printable certificates in approved formats, discharge summary, referral letters.
30. **Imaging.** Requests exist. Add scheduling, safety questions (pregnancy, contrast allergy, kidney function), signed reports and critical alerts. Store large images outside the main database, not on phones by default.
31. **Intensive care and special charts.** Intensive care, fluid balance, newborn, antenatal. Check what exists.
32. **NHIA claims.** HMO receivables exist. Add enrolment checks, authorisation codes, tariffs, batches, rejections, resubmission.
33. **Government statistics.** Monthly NHMIS summary for DHIS2 and the disease surveillance list, using current official forms.

### C. Later
34. Staff rota, leave, attendance. No payroll.
35. Equipment, maintenance, oxygen, sterile supplies, laundry.
36. Incident reports and complaints.
37. Eye, dental, dialysis, physiotherapy and cancer forms.
38. In-app help desk and training mode.
39. Full export of a hospital's own data.

For B and C, send me a one-page plan before building each. A senior person in that department must check it.

## NEVER TESTED, TREAT AS UNPROVEN
New patient registration, device syncing, many users at once, backups, the live server, NEWS2 in children and pregnancy, release of a critical lab result.

## REPORTS
After each stage: items done with test output, items already fixed, files changed, what is unfinished, and choices you made. Then start the next stage.

At the very end: the APK, computer install link, MASVS gaps, open CodeRabbit and scan findings, how to switch demo mode, how to undo the merge with the tags, `docs/HOSTING.md`, and everything I must do myself.

If you disagree with anything, say so and why.
