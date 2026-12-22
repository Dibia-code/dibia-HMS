# Dibia HMS | Hospital evidence overview
22 December 2026 · Proposed changes through PR #64 · Training and engineering evidence only

The team has tested software with fictional records. No hospital has yet demonstrated shorter queues, fewer errors or uninterrupted operation in these tests. PR numbers refer to proposed changes in Dibia-code/dibia-HMS. The existing public demo and live services have not been switched to this version.

## What the checks show

Unless dated separately, results below are from 22 December 2026. Counts are selected examples from the totals below. Some checks address two problems.

| Hospital concern | What was built | Method and result | What remains unproven |
|---|---|---|---|
| Network or server drops | #12, #15, #18 preserve conflicting patient edits for review and keep nurse training drafts until confirmed. | Two automated phone checks passed for restart and access after disconnection. An isolated database check rejected a stale department update. | A whole shift offline, simultaneous edits on real phones and complete recovery after a server outage. |
| Power cuts | #18, #20, #22 support mobile draft storage and installation on battery devices. | One automated restart check passed. A newer edit survived confirmation of an earlier one. | Saving every field as typed, abrupt battery loss and actual battery life. No physical power-cut test. |
| Local hosting | #23 provides a Nigerian hosting plan, backup procedures for three copies and a restore rehearsal. | On 21 December one encrypted local restore matched 67 tables. The database restore took 582 ms. A separate 100-client database exercise recorded zero failures. | Three independent copies on site and off site, Nigerian deployment, full recovery time including files and failover during an outage. |
| Slow sign-in and crashes | #16, #18, #21, #36 restrict offline return to an approved user for a limited period and reduce Android download size. | One automated access check passed. No successful install confirmed on the Galaxy S9+. | No measured sign-in time, first sign-in offline, crash rate or long-running device test. Database timings do not measure login. |
| Registration and payment queues | #7, #8, #13, #26 check consultation billing, allow emergency or approved credit exceptions and support appointment check-in and simulated transfer confirmation. | Four automated billing checks passed for clinician attribution, collection exceptions, missing fees and daily audit. | Emergency arrival through discharge, automatic charging of every test exactly once as ordered, and actual queue times. |
| Payment fraud | #9, #10, #13 separate pending money from receipts and verify signed TEST payment events with the simulated provider. | Three provider checks passed covering forged events, reference, amount, duplicates, expiry and reversals. One receipt check excluded pending money. | Real provider settlement, reversals and preventing premature receipts on every payment route. |
| Wards without Wi-Fi | #24 prototypes forwarding between nearby devices and waiting for a server acknowledgement. | One automated simulation passed with three participants and two routes. | No physical Bluetooth or hotspot transfer, range, battery or device compatibility measurements. |
| Doctors working remotely | #27, #29, #30 propose approved on-site devices, remote app access, patient visibility and protection of sensitive screens. | Design only. Zero remote clinical sessions tested. | Owner approval, consent review, implementation and device testing. Ordinary websites and unmanaged iPhones cannot guarantee screenshot prevention. |
| Clinical safety | #2–6, #28, #55 address allergies, impossible readings, critical results and the higher blood pressure category. | Ten selected staff checks passed, including four allergy safeguards, three vital-sign checks, two critical-result checks and one blood pressure check. One separate imaging acknowledgement check passed. | Clinical approval of thresholds, local protocols, real alert delivery and staff response. These checks cannot establish patient outcomes. |
| Hospital data ownership | #64 prepares a scoped export with checksums and private attachments, requiring two different approvers for request and release. | Two automated export tests passed. One temporary database exercise returned 52 sections and excluded the other fictional hospital’s patient. | Full customer export and independent re-import, large archives above the 64 MB limit and completeness with real storage. |

## Department work and training

PR #51 adds a clinical review lock. Clinical workflows default to off for real facilities. Enabling requires a named reviewer, role, date and decision, with an audit entry. Training displays “Not yet clinically reviewed”. Three automated checks passed for locking, review details and invalid or unauthorised requests. A local database exercise checked enabling and disabling. No clinical approval is claimed.

| Item and PR | Scope of the first working version |
|---|---|
| 27 · #52 | Blood screening, matching, issue and bedside checks |
| 28 · #53 | Mortuary admission, holds and witnessed release |
| 29 · #54 | Birth, death, discharge and referral records |
| 30 · #55 | Imaging findings and separate critical acknowledgement |
| 31 · #56 | Intensive care observations and fluid balance |
| 32 · #57 | NHIA claim workflow, without live insurer submission |
| 33 · #58 | Statistics and reporting, without official submission |
| 34 · #59 | Shifts, cover and attendance |
| 35 · #60 | Equipment records |
| 36 · #61 | Incident reporting and independent review |
| 37 · #62 | Eye, dental, dialysis and cancer observations for review only |
| 38 · #63 | Support tickets and practice access |
| 39 · #64 | Facility export with the limits above |

The Android training app is a separate staging client. The browser exercises in #38–50 are guided practice scenarios. The department screens are workflows for entering and reviewing records. The browser demo saves fictional changes locally. It does not demonstrate a shared hospital database or full native mobile coverage.

## Totals and outstanding checks

On 22 December 2026 all 205 automated tests passed. The server passed 94 including 18 department checks, the staff web app 101, the phone app 9 and the relay simulation 1. Zero failed or skipped in these suites. Staff and demo builds and phone type checking passed. Separately, all 16 migrations ran in a temporary PostgreSQL environment with simulated authentication and storage infrastructure. Local browser checks opened all 13 screens at both 375 and 1366 pixels and verified fluid balance after reloading.

GitHub reported 64 successful checks each for Gitleaks, OSV-Scanner and Semgrep on PRs #1–64. These 192 results are separate from functional tests. They do not certify security or prove the entire repository history is clean.

### Failed or skipped

- Android installation failed on the reported handset. The cause is unresolved.
- Vercel limited preview builds. The complete updated staging workflow and production rollout were not verified.
- Physical outage, relay, external provider, large export, on-site recovery and clinical acceptance exercises remain outstanding.
