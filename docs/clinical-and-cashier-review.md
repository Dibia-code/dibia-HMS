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

## Ward setup and Nigerian staff titles

The owner or hospital administrator creates wards and configures room and bed labels. They can appoint an active nursing account as ward lead after checking the person's registration and current licence. The assigned lead can edit the details of that ward. Ward leadership is an assignment in Dibia, and the staff member can separately hold a professional appointment such as Chief Nursing Officer or Nursing Officer in Charge. The facility retains responsibility for verifying credentials.

Staff administration now shows professional title and workspace roles separately. Selecting House Officer, Medical Officer, Resident Doctor, Registrar, Senior Registrar, Consultant, or a nursing title does not automatically grant clinical rights. House Officer should be a supervised workflow at an accredited training institution. A Healthcare Assistant (Auxiliary) or Ward Clerk should have a support workspace limited to delegated operational tasks. A separate nursing workflow should maintain named ownership for assessments, nursing intake, and sign-off. If no registered nurse is available, record the coverage gap, route operational placement to authorised duty staff, and escalate the outstanding clinical work through facility policy. A title and licensing record do not replace local approval or credential checks.

Room and bed labels now appear as admission suggestions. This is the configuration stage. Stable bed identifiers, live occupancy, transfer history, shift-level clinical cover, support-only permissions, training supervision, and licence verification remain planned. Admission placement continues to allow manual labels and an unassigned state.

Sources: [MDCN guidance for House Officers](https://mdcn.gov.ng/page/recent-news/press-release-on-professional-ethics-for-house-officers), [NMCN registration](https://www.nmcn.gov.ng/unitreg.html), [NMCN licensing](https://www.nmcn.gov.ng/licensing.html), [National Orthopaedic Hospital Benin staffing cadres](https://nohbenin.gov.ng/careers.php), and [Federal Teaching Hospital Ido Ekiti recruitment](https://fethi.gov.ng/docs/fethi2025advert.pdf).

### Demo decision: staffing and shift handover

- Staff and ward setup: keep verified nursing credentials, staff membership, ward assignment, and actual duty coverage distinct. Show the next rostered RN and expected shift start in WAT when known.
- Admissions and support: preserve placement and allow authorised staff to send operational notes under their own name and role in both staffing scenarios. Doctor review remains available while nursing intake is open.
- Nursing worklist: keep the duty lead responsible while the rostered RN is off duty. At confirmed handover, route the open intake to the incoming authorised RN. A scheduled start alone does not confirm cover. Keep escalation with the duty lead if no eligible RN is confirmed.
- Doctor worklist: show the coverage gap and any shared support note separately from signed nursing observations. A signed doctor round does not close outstanding nursing intake.
- The standalone prototype shows a fictional roster and a manual shift handover. Automatic routing requires live roster, credential, ward assignment and task services.

### Demo decision: note-writing guidance

Use a short prompt and a faint example in empty support, nursing, and doctor notes. Keep the prompt visible while typing. Examples should show the expected structure and never populate, autosave, or count as a signed entry. Use role-specific prompts when extending this pattern to live charting.

### Demo decision: information available during a ward round

- Show admission observations alongside later nursing observations, with source, author and time. Use age- and service-appropriate observation sets and preserve missing values explicitly. The adult example follows the [NICE CG50 observations guidance](https://www.nice.org.uk/guidance/cg50/chapter/recommendations) as a design reference.
- Show active, held and discontinued orders separately from administration events, including last dose, omitted doses and reasons when applicable. Keep admission medication reconciliation visible. [WHO medication safety in transitions of care](https://www.who.int/publications/i/item/WHO-UHC-SDS-2019.9)
- Track pending, final and amended results with review ownership and follow-up. [SAFER test results reporting and follow-up](https://healthit.gov/wp-content/uploads/2025/06/SAFER-Guide-8.-Test-Results-Reporting-Final.pdf)
- Nursing owns its flowsheet and entries. Surface signed nursing observations and handover read-only to authorised doctors, with drafts visible only within their permitted workflow. Support notes retain separate authorship. The prototype uses sample orders, labs and initial vitals and stores nursing intake locally. Live feeds, repeated observations, medication administration and result acknowledgement remain implementation work.
