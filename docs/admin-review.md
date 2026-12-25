# Admin review on the clinical and cashier branch

## Audit and changes

At ac4d8a6 the hospital dashboard counted all retail sales, including credit. CEO View subtracted some refunds but used a separate calculation. The new shared collection ledger includes positive cash, transfer and POS amounts for confirmed entries, dates each refund or reversal in West Africa Time, and retains receipt references. The overview groups net receipts by collector, branch and service. A receipt with one known service uses that service. Mixed or unidentified charges remain Central. A mixed receipt is never split by guessing how a partial payment was applied. Collection filters affect the receipt panel only. Patient charges and balances are current across all visit dates. HMO receivables and retail credit are separate. Recorded receipts still need bank and drawer reconciliation.

Staff had role and override controls but no combined preview. Review the effective grants, including individual denials, before saving. The chief cashier uses Cashier, billing view and the explicit cross-department review grant. This grants receipt review within the assigned branch without POS sale authority. Pharmacy cashier sales, refunds and shift reports are personal and branch scoped. A cash drawer balance is available in Close shift. Pharmacy credit sales do not establish the remaining debt on a mixed visit. That needs allocation and reconciliation before pharmacy-specific patient balances can be shown. Review other roles and grants on multi-role accounts.

Ward Settings previously used a list of space names and recommended flexible cover. The room and bed builder preserves those existing placement labels and checks local occupancy. Assign a verified lead, then add nursing and support members. Membership is required for the shared chart, and a lead assignment does not start duty. Existing wards need team review before rollout. Only a current verified RN on accepted patient duty can sign nursing entries in the integrated chart. The previous flexible setting falls back to RN roster mode. No RN on staff disables nursing duty, including prior assignments. During a temporary gap an eligible assigned RN must explicitly take duty. Authorised support staff use their own names for operational notes and escalation in either scenario. Role selection is separate from designation.

For placement only, use Ward support with queue view and admission recording enabled. Queue records the decision maker, recorder, time and placement updater. Leave the space blank until assigned. Clinical authority is separate. Queue management retains its existing admission actions. The broader queue view includes other open visits within the branch. Approve this visibility before granting access.

## Nigerian sources and decisions for facility approval

Reviewed 14 December 2026. These public sources do not establish a particular hospital's approved operating conditions.

- [NMCN registration](https://www.nmcn.gov.ng/unitreg.html), [practising licence](https://www.nmcn.gov.ng/licensing.html) and [Code of Professional Conduct](https://www.nmcn.gov.ng/codec.html) distinguish professional registration, licensing and accountability. Require documented verification, expiry review and revocation. Designation, supervision and software access cannot substitute for credentials. Confirm authorised cadres and privileges separately with each relevant regulator, including community health practitioners. No shared auxiliary medication or nursing sign-off privilege is assumed.
- [Lagos HEFAMAA private hospital minimum requirements](https://hefamaa.lagosstate.gov.ng/private-hospital/) parts B and G list ward infrastructure, an RN in charge of nursing services, one registered staff nurse or staff nurse/midwife per eight inpatient beds per shift, and optional aides. This is a Lagos private hospital example. The demo uses fictional Abia addresses. Confirm applicable state, facility category, approved beds, minimum staffing and services with the licensing authority. The no-RN setting records a gap. It does not authorise inpatient operation below the applicable standard.
- Facility leadership must approve who can record verbal decisions, confirmation deadlines, admission charging, escalation contacts, response times, transfer and diversion criteria, roster acceptance, handover, permitted support tasks, medication policy and downtime procedures. Escalate a staffing gap immediately under that policy. A recorded note does not prove the contact received it.

## Verification and limits

Use /demo with synthetic records in a fresh browser. Test Hospital Admin, Chief cashier, Pharmacy cashier, Nurse (Medical and Maternity lead), Auxiliary staff and Ward duty desk. Check both staffing settings, receipt filters and original references, revoke cross-department review and switch accounts. Run node --test backend/test/*.test.js and node --test hms-app/tests/*.test.js from the repository root, then npm run build in hms-app.

This is a review branch. The ward assistant role migration and authenticated PostgreSQL workflows require staging validation. Existing direct database policies, offline data retained on shared devices, simultaneous allocation on different workstations and revocation while offline require separate checks before live use. The API filters snapshots and incremental records. Rehydrate after changing scope to obtain historical records that were previously filtered. Older standalone walkthroughs have independent fictional data. No facility approval or production deployment is implied.

## Delegating day-to-day oversight

In Staff & Permissions, the owner or hospital administrator enables Hospital-wide oversight on a staff account. Review existing roles first. The General Manager appointment covers every branch and adds operational review and owner handovers. It confers no authority to grant access, issue refunds or sign clinical decisions. Existing roles remain effective. Disable oversight to revoke it. For a manager-only account, assign a replacement role or suspend the account.

Use fictional Nneka Obi to review collections, outstanding balances, shift differences, bed use, staffing and stock. Flag a short operational handover for owner attention and refresh the owner dashboard. Keep patient details out of notes. The latest ten entries appear in the app. No external notifications are sent. Keep the dashboard walkthrough first, then demonstrate appointment and removal during staff review before ward settings.

## Patient self-pay

Filter collections by Patient self-pay. The fictional ₦5,500 transfer DEMO-PS-001 belongs to Umuahia Outreach and has no cashier. A trusted payment integration must persist channel patient_self_service, completed status and providerReference after verifying settlement, tenant, amount and invoice and deduplicating callbacks. Unconfirmed transfers must remain outside receipts. Ordinary client sync cannot create provider receipts. Checkout and provider callbacks were unavailable on this branch and remain to be connected.

Apply 202612140002_general_manager.sql in an isolated review database before authenticated testing. Verify a manager-only account, revocation on the next request, hospital isolation, handover visibility and duplicate payment callbacks before rollout. Browser review used fictional local data only.

### Gradual delegation

In Staff, edit Nneka Obi and choose individual duties under General Manager. Start with inventory viewing or audit review. Add expense recording, supplier and purchase order management, or inventory editing independently. Inventory editing includes viewing. Existing branch restrictions continue to apply to operational changes. Audit review can expose sensitive staff activity, so agree on access with the owner first.

The owner or hospital administrator controls the appointment. Explicit denials take priority. Removing oversight clears the selected duties in the form and the API ignores them without the appointment. Separate roles and direct grants survive. Check the combined access summary before saving. No duty here confers clinical authority, staff administration or refund permission.

### Version 3 integration with clinical/dictation-review

Each duty can last until revoked or for 4, 8, 12 or 24 hours from selection. Check the WAT expiry before saving. Existing access audit records capture the individual grants including their expiry. The shared policy evaluates each timed grant at read and write checks. The browser refreshes permission state at expiry and on focus. A limited duty does not curtail an independent grant. No schema changes are needed for these strings in the existing grant list.

The PR #87 browser rehearsal now separates staffed bed and receiving desk management, appointment administration and optional deposit configuration. The three TEST duties never grant hosted writes to appointments, payments or facility settings. Staffed capacity still goes stale after ten minutes. Collections in the fictional hospital are marked TEST.

Central follow-up includes server-authoritative scheduling against rosters, authenticated capacity and appointment updates, provider settlement, deposit policy, delegated approvals, department and service configuration and staff supervision. Review existing department rights separately before granting a manager appointment. Validate remote revocation, offline caches and queued writes against a temporary database before rollout. No clinical credentials, production activation or remote access change is included.
