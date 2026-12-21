# Reviewing a patient’s case outside the facility

**Proposal for owner approval · No implementation yet.** Remote access starts off for every role. The time limits and alert threshold below are proposed pilot settings.

## Inside the facility

Normal access requires an approved device and a fresh check against the facility’s registered Wi-Fi. The device must prove its identity to a trusted verifier reachable only on that network. A matching network name, VPN or GPS position alone cannot establish presence. The verifier can work locally during an internet outage. On network loss or change, hide records and lock the local cache, including unsent work. Preserve drafts. Do not switch automatically to remote access.

Use coarse location only as supporting evidence at sign-in and when opening a record. Never poll in the background or store coordinates. If unavailable, rely on the device and network checks. If evidence conflicts, lock normal access pending a fresh check.

## Starting a remote review

The facility administrator enables eligible roles and can revoke access immediately. For the pilot, only doctors have a defined remote workflow. On an approved device, the doctor explicitly selects a current patient assigned to them and gives a reason. No directory search or access to former patients. The server checks facility, role, active care assignment, device and consent before each view. Discharge, reassignment or revocation ends access.

Require a PIN **or** biometric plus a fresh one-time code from a separately enrolled authenticator for every session. Limit attempts and reject reused codes. One session covers one patient for ten minutes, with a two-minute idle lock. End it on backgrounding or connection loss. Reopening requires a new session.

## Patient choice

| Facility policy | Before showing the case |
|---|---|
| Notify only | Record the notice and notify the patient through their chosen channel. Respect any recorded refusal. |
| Approval required | Show the doctor, purpose and expiry in the patient app. One tap approves this session only. Denial, silence or expiry blocks access. |
| No patient app | Record the patient’s choice at registration, including scope, duration, staff witness and withdrawal method. Require valid recorded permission where approval is required. |

Hide HIV, mental health and similarly sensitive information by default, including summaries and attachments. Require explicit approval for the particular result and session even under notify-only. Without the app, require a fresh documented decision through verified facility staff. General registration consent is insufficient. Withdrawal ends access immediately. Keep notification previews free of clinical details.

## Display and accountability

Default to read-only. Offer no editing, printing, downloading, copying, sharing or offline storage. Watermark every screen with the doctor’s name, facility and time. Block screenshots and recording. Deny remote viewing on browsers or devices that cannot enforce capture protection. A separate camera remains a risk.

Before returning content, append a tamper-resistant event visible in the patient’s access history showing who viewed which section, when, why, facility and consent basis. If logging fails, deny the view. Flag unusual activity for facility admin review, initially five distinct patients in 30 minutes between 22:00 and 06:00 Lagos time. Log denied attempts separately. Never include clinical content in alerts.
