> Handoff from an earlier checkout. Recheck implementation assumptions against the current pilot, including phone-app and the training APK. Follow AGENTS.md and the current upgrade plan. Approved icons and optional PWA patch are in [play-handoff](play-handoff/).

# Dibia | First-client workflow rehearsal

Scope is a proposed outpatient visit with optional pharmacy and billing. Use only the departments enabled for the client. This is a source review and rehearsal plan. No live workflow has been certified.

## Walk one visit through the facility

| Owner | Action | Who should see what next |
|---|---|---|
| Facility administrator | Confirm branch, departments, service charges and role assignments. Sign in separately as each role. | Each staff member can reach their own workspace and the actions below. Check with non-admin accounts. |
| Reception | Search first. Verify the patient with two identifiers. Reuse the record or register once. Check for an open visit before starting another. Select department and clinician where known. | Queue staff see one waiting visit. Carry the visit number and patient ID through every handoff. |
| Queue staff | Confirm the assignment and set With doctor when care begins. | The intended clinician can locate the correct patient. If unassigned, resolve ownership before moving on. |
| Clinician | Open the patient record. Confirm how the facility records the consultation and communicates an authorised prescription. | With medication, hand the prescription to pharmacy through the agreed process. Without medication, queue staff route to cashier if charges apply or pending discharge when care is complete. |
| Pharmacy | Check the patient and intended visit before entering the prescription. Review quantities, stock and any remaining items. | For a partial fill, pharmacy owns follow-up. Completing a prescription at pharmacy sends the visit to cashier. Check for any other outstanding orders first. |
| Cashier | Find the visit by number. Verify charges, collect payment and check the receipt and remaining balance. | Report settlement or any outstanding amount to queue staff. A receipt alone does not close the visit. |
| Authorised queue staff | Check outstanding work and any balance under facility policy. Confirm the clinical disposition. Select Close visit and the appropriate reason. | Visit disappears from the active queue. Verify the patient record and receipt remain retrievable. |

## Decisions before the first live visit

1. Confirm how clinicians document care and send prescriptions. The doctor row opens PatientRecord. The only createPrescription call in the HMS interface is in dispensing. If electronic clinician entry is expected on day one, this path is incomplete.
2. Rehearse two open visits for one patient. DispensingPage.jsx selects the newest open visit automatically. If staff cannot verify the intended visit, stop before saving. Require explicit selection when multiple visits are possible, or establish that only one can exist.
3. Name the person with QUEUE_MANAGE who owns closure each shift. QueuePage.jsx offers closure independently of settlement. Payment records and clinical disposition need separate checks.

## Rehearsal checklist

Use fictional data in a test facility. Record the role, device, expected and actual outcome per step. Mark each pass, fail or out of scope. Recheck failures after correction.

- [ ] New patient, then returning patient with the same name as another person. Verify identity, history and no duplicate registration.
- [ ] Department-only routing, assigned clinician and reassignment. Verify who can see and act on each visit. The doctor filter also includes visits marked With doctor regardless of the named assignee. Check against the facility's access policy.
- [ ] No prescription, zero charges and a completed visit. Verify no unnecessary queue stop.
- [ ] Pharmacy walk-in, partial fill, then completion. Verify stock, bill and remaining items exactly once on separate devices.
- [ ] Partial payment, balance settlement and receipt retrieval. Verify that a second cashier sees the correct outstanding balance.
- [ ] Disconnect one test device after registration, reconnect and refresh both devices. Confirm one patient and one visit. Repeat with a test payment and check for duplicate charges or missing receipts.
- [ ] Patient leaves early. Verify the closure reason and that unfinished work is accounted for.
- [ ] Sign out on a shared workstation. Verify the next user cannot reopen a previous user's restricted record.

## Source pointers

Paths relative to hms-app/src. Review router.jsx, features/reception/ReceptionPage.jsx, features/queue/QueuePage.jsx, features/doctor/DoctorPage.jsx, features/dispensing/DispensingPage.jsx, features/cashier/CashierPage.jsx and data/repository.js (createPrescription, dispensing completion and recordPayment). Check data/sync.js against an actual configured test backend.
