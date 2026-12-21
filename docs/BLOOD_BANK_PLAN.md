# Blood bank · review before implementation

**Decision requested from the senior blood-bank lead.** Confirm roles, release rules, required records and downtime procedures. This plan describes software controls. The facility’s approved transfusion procedures govern clinical decisions.

## Trace one unit from donation to recipient

1. **Receive and label.** Authorised staff register the donor and consent, record the donation and allocate a unique barcode to each component linked to the donation. Keep donor identifiers restricted to blood-bank staff. Require a reason and audit entry for a reprint. A duplicate label cannot create another unit.
2. **Hold and release.** Record group, screening status, review, location, storage history and expiry. Hold units until authorised release. Block unscreened, reactive, expired, incompatible, quarantined, recalled and already-issued units. Record disposal and returns without erasing custody history.
3. **Request and reserve.** A qualified clinician requests a component for a current patient. Record specimen identity and the laboratory’s compatibility decision. Reserve one unit for one patient in a single server transaction. Reject concurrent claims. Never infer compatibility from a patient profile alone.
4. **Issue and administer.** At issue and again at bedside, two distinct authorised staff independently confirm the patient, component and barcode. Recheck current eligibility at both steps. Stop on mismatch, missing evidence or stale status. Record times, signers, outcome and any reaction. Route an urgent alert to the responsible team and keep it open until acknowledged.
5. **Emergency and downtime.** Require named senior approval, a reason and later review for an emergency release. No silent override of a safety block. If authority cannot be verified offline, permit draft requests only. Use the approved paper downtime procedure and reconcile with two staff when connectivity returns.

## Controls and acceptance

Restrict by facility, branch and job function. Audit every view, state change and override. Preserve links in both directions for recalls. Report availability by component, expiry, waste, unresolved requests, exceptions and adverse reactions without exposing donor names.

Use fictional cases to test two stations reserving the same unit, repeated scans, lost connectivity, one staff member attempting both signatures, status changes between issue and bedside, wrong-patient scans, expiry and a complete recall trace.

## Senior review record

- Reviewer, role, facility, date and local procedure version — pending.
- Required decisions — permitted signers and emergency scope, storage exception handling, reservation expiry, barcode standard, reaction escalation, retention and downtime reconciliation.
- Outcome and requested changes — pending. No implementation before review.
