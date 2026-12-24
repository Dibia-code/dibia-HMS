# One Dibia app, separate workspaces

Proposal for review · 24 December 2026

## What someone sees

Open Find care without signing in. Search verified public listings by area, service, hours and price. Label the last confirmation of availability and offer a call option where information may be stale. Today the mobile training directory uses fictional listings only.

After sign-in, show My care and, only for verified workers, a separate Work entrance. A worker who is also a patient enters My care as a patient. Require staff authentication and device checks again on return to Work. Clear prior records, drafts and navigation when identity or facility changes. No shared login between staff and patient sessions.

## Register once and claim safely

1. Search the current facility first. Show possible matches for confirmation. Never merge people on a name or shared phone alone. Offline records need a separate reconciliation step.
2. Record who owns the contact number. An emergency can begin without a number or identity. Issue a temporary local reference and put unresolved contacts on reception’s follow-up list. Respect a declined contact. Allow care without an app.
3. Offer an optional one-time claim at reception after in-person verification. A code or QR must expire, be single use and carry no clinical information. Verify possession of the number separately. Support assisted recovery for a lost or recycled SIM. A printed ID by itself must never unlock a record.
4. A parent requests a link for each child. Facility staff verify identity and authority, record the basis, scope and expiry and handle contested guardianship privately. Use a separate patient record for every child. A contact or next of kin has no automatic access. Reassess access at adulthood and support revocation. Review with Nigerian counsel before real use.
5. Keep patient access, notifications and medicine tracking in the patient area described in [patient-app.md](patient-app.md). No invitation or external message is sent by this proposal.

## Independent facilities

| Registration choice | Default workspace | First pilot journey |
|---|---|---|
| Pharmacy | Prescription intake, dispensing, stock, till and reconciliation | Verify an outside prescription, check allergies and interactions, dispense against stock, reconcile the receipt |
| Diagnostic laboratory | Walk-in registration, orders, samples, worklist, results, review and billing | Register or identify a patient, collect an authorised sample, record findings, verify and release |
| Hospital or clinic | Departments selected by the facility | Route a patient to an internal service or offer a referral |

Give each independent operator its own organisation, branches, staff credentials, billing and audit history. Verify premises and professionally responsible staff with the applicable regulators, including PCN for pharmacies and MLSCN for medical laboratories. Require Dibia approval before activation or public listing. Test access across facilities, roles and branches on the server as well as the screen. Disable unrelated modules and hospital-specific setup questions.

A referral name is a suggestion only. Future verified referrals should use a recipient organisation ID, patient authorisation, a minimum necessary order and an audited return of the released result. A typed name never routes records or gives another organisation access. Keep a paper-compatible reference when offline. Never send to a guessed recipient.

## Who can change the laboratory form

- Facility admin manages catalogue, price, availability and assignment of a laboratory head. Keep routine FBC, ESR and malaria testing separate. A future approved bundle should show each component and its charge before confirmation.
- Assigned laboratory head manages configured critical limits and escalation timing. Require local validation of instrument units and reference intervals before clinical use. Record clinical decisions separately from personal preferences.
- Scientists can switch between grouped and compact entry. This never changes the bill, minimum panel, abnormal flags or signing permissions. A blank precaution means nil recorded. Only an explicit check confirms none.

## Next implementation sequence

First reconcile the patient app source and identity model with the separate patient design. Next test a fictional adult claim, two siblings sharing a parent number, a declined contact, a lost phone and emergency reconciliation. Then implement independent provider onboarding with separate fictional organisations and test denied access before any cross-facility exchange. Installation, legal review, clinical approval and field tests remain outstanding.
