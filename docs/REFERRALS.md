# Authorised referrals

## Rehearsal

Use the browser demo with fictional data. Open Referrals, prepare a sample letter and read the four fields. Enter TEST-01 as the consent record reference, confirm and send. Copy the patient handoff code. Switch to the receiving lab, enter the code, confirm the mock identity check, accept and view. Confirm completion, return to the clinic, withdraw and switch back to verify access is closed. Both demo roles run on the same device. No message goes to another person.

## Staff workflow

In Clinical documents, select an existing patient and choose a verified destination when drafting the referral. A typed destination alone supports paper use. A registrar or consultant signs. Only the approved signing professional may send that letter to the exact destination. Review the purpose, relevant medicines, allergies and minimum necessary summary. Exclude identifiers and irrelevant details from free text. The software does not automatically redact these fields. Keep signed consent in the facility’s consent register. The electronic reference and staff attestation do not independently verify that document.

The patient presents the private code in person. The named receiving professional checks the patient against the original referral and their own registration before accepting. No patient ID is linked across organisations. The receiving facility gets only the four reviewed fields on an explicit, logged view. Completion acknowledges the handoff. It neither releases results nor authorises treatment. Use the approved clinical escalation process for urgent care. Never delay emergency care for a code.

Access ends at the earlier of 72 hours and the agreement expiry. Withdrawal blocks subsequent opens. Previously displayed information cannot be recalled. The viewer clears on hiding or loss of connectivity and times out. Do not rely on websites to prevent screenshots. A failed request must be checked by refreshing before trying again. No background delivery is queued.

## Integration contract for other contributors

- Branch from the latest workflow stack. Keep the staff and patient interfaces in one product with separate authentication contexts. Preserve the roles and staff identity in the verified server session. Do not accept a browser-supplied tenant.
- Provider onboarding owns verification, agreement approval, deactivation and credential lifecycle. A private referral route names two active tenants, their branches, one sender, one receiver, receiving profession, an approval reference and an expiry. Keep routes disabled until approved. Issue a new ID for changes. Never reuse route IDs or allow a contact suggestion to create a route.
- The patient team owns verified claim, guardian authority, consent records and revocation. Neither a contact phone nor the handoff code grants account access. Until linked, staff must record the consent reference manually and handle withdrawals directly.
- The referral API is outside ordinary offline sync. The new migration creates no agreements. Both real branches require clinical review of module 29. Before any real deployment, verify legal basis, provider governance, individual access and revocation procedures, retention, incident handling and clinical sign-off. No independent providers have been onboarded by this change.
- Returning results electronically requires a separately authorised released-report workflow. It is intentionally outside this letter transfer. No payments, messages or referrals have been sent to live services.

## Verification

Run backend/test/referrals-postgres.mjs from the repository root with @electric-sql/pglite 0.6.4 available in an isolated test workspace. It creates its own in-memory database, applies the SQL files and supplies local Auth and storage stubs. No hosted database URL is used.
