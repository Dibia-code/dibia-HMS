# Clinical and cashier workflow review

## What this branch changes

- **Shift close** has its own navigation group. A Pharmacy Cashier reaches the pharmacy counter and shift close through their existing permissions. Visiting patient payment requires permission to see the bill as well as permission to collect.
- The backend HTTP snapshot and incremental sync apply financial entity permissions before sending payments, pharmacy sales, refunds, and shift reports. The incremental cursor advances through filtered entries so a staff member can still receive later updates.
- Owner collections show patient billing and pharmacy counter activity by branch and collector, in the West Africa Time reporting day. Cash, card and transfer are included. HMO and credit are receivables. Refunds use the recorded date. This is an operational view of recorded transactions and depends on the quality and completeness of the underlying ledgers.
- Queue staff with the existing queue management permission can record a verbal admission, capture the clinician when known, add a ward and bed separately, and update placement after admission. The admission timestamp and original recorder are retained when placement changes. The Admissions filter links from the doctor workspace, which now separates outpatient work from assigned admissions.

## Remaining financial access work

| Area | What exists | What needs to change |
| --- | --- | --- |
| Pharmacy balances | Pharmacy has OTC sales and dispensing adds drug charges to the overall visit bill. Patient billing uses a single visit settlement. | Create a pharmacy subledger with charges, collections, and refunds scoped to the pharmacy desk. Allocate mixed receipts and reconcile pharmacy and central balances before enabling pharmacy-only patient debt or payments. |
| Cashier desks | Patient billing and pharmacy POS have separate actions. Shift close totals the operator's activity. | Give each cash desk an identity and assign collection and supervisor scopes by branch and desk. A staff member on two desks needs separate shifts and payment context. Chief cashier oversight should be explicit. |
| Financial data access | HTTP sync filters the principal financial entities on this branch. Visits still contain charge lines, and audit and financial entities have their own data paths. Previously downloaded records live in a browser database shared by the tenant. | Review direct database policies and all sensitive payloads, scope cached data and cursors by authorized session, and account for pending offline transactions when cleaning up old cached data. Verify direct routes, exports and shared-workstation role changes. |
| Owner access editor | Staff already has role selection and individual grants and denies. | Show a short list of workspaces and the desks a person can collect for or supervise, then show the effective access before saving. Keep detailed overrides in an advanced section. Verify that removing rights takes effect on shared workstations. |

## Clinical decisions and dependencies

| Workflow | Current gap and proposed behaviour |
| --- | --- |
| Reception | Reception can open and route a visit. Admissions on this branch live in the general Queue. Give Reception a link to current admission and placement status and permission to record a verbal decision when the facility authorises it. |
| Verbal admission | An authorised person on duty records whom the decision came from, when it was made, and the intended ward if known. Preserve who actually recorded it. The placement can be completed immediately or appear as **Placement pending**. Record the clinician's confirmation separately where the facility requires it. |
| No nurse on duty | Route the placement task to the designated duty role or shift lead. Allow authorised staff to allocate a space under the facility's policy. Keep outstanding nursing intake assigned to the next nurse or escalated to the duty lead. |
| Rooms, wards and beds | Free text is the current starting point. Model configurable wards, rooms and bed spaces with availability, occupied and out-of-service states. Prevent double allocation and preserve transfers and discharge history. Include an explicit unassigned state. |
| Nursing workspace | Add a patient list by ward or assignment, nursing intake, vitals and observations, nursing notes, handover and tasks due. Separate clinical orders, reminders and completion records. Show who did what and when, and surface overdue tasks with a named escalation owner. |
| Doctor workspace | Use the existing consultation and ward lists as entry points. Add encounter drafts with autosave and resume, explicit sign-off, orders and referrals, and pending clinical tasks. Keep one shared chart with distinct authorship for doctor and nursing entries. |
| Results | Connect lab requests and results to the encounter. Assign an owner, due time and escalation path for review and follow-up. |
| Cashier and admissions | Billing already calculates admission and stay charges. Show ward and billing status for the cashier, with collection and receipts in their own workspace. Define when a reserved bed or pending placement begins accruing charges under local policy. |

## Review scenarios

- A pharmacy-only user can sell, refund when permitted, and close their shift without opening hospital bills. A central cashier can settle a patient bill without entering Pharmacy.
- An authorised person can record an admission from a verbal decision, leave placement pending, and later assign or update a space without resetting the admission date.
- A doctor sees a visit assigned to another doctor only through an explicitly authorised coverage workflow. The assigned patient's admission appears in the ward list.
- The owner can trace a recorded collection to its desk, branch and collector, and reconcile refunds separately from HMO or credit balances.
- Test these scenarios with staff at the first private hospital, including an interruption, a shift change without a nurse present, and two staff working from the same workstation.
