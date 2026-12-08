# Clinical demo review

The existing Ward Round reference is `hms-app/public/ward-handoff-demo.html`. Its observation and handover changes are already in the history of `review/clinical-and-cashier-workflows`. The integrated demo uses the existing visit, admission, Pharmacy and Cashier records. Demo clinical data belongs to fictional Demo Hospital and stays in browser storage.

## Walkthrough

1. Choose Doctor at `/demo`. Open Emeka Nnamdi from **Clinical → Consultations**. Check the patient and visit identifiers, observations, allergy status and recorded prescriptions.
2. Enter a reason, assessment and plan. Save the draft, reload, reopen the visit and confirm that the draft returns. Sign and find the encounter under **Completed**. Corrections append an author and time while retaining the signed note.
3. Send a fictional investigation. Switch to Laboratory and release a fictional result. Return to Doctor and open the same visit to see the result. The requested and final states use the same order ID and encounter ID.
4. In **Clinical → Ward rounds**, open Zainab Sule in Medical Ward, Bed 04. Sign a round. Switch to Nurse to acknowledge it, then return to the chart to see the acknowledgment. Use **Start next round** to preserve the prior round and create another.
5. Reception can register and assign a new fictional visit to Dr. Okafor. If the doctor chooses Cashier when signing, the Cashier worklist receives the visit with its existing consultation charge. Pharmacy receives a separately submitted prescription through Dispensing. Demonstration prescriptions must use approved teaching examples or an explicitly fictional, non-dispensable transport fixture.

## Verification and limits

- Browser checks confirmed an assigned Reception visit through a signed consultation to Cashier and a ₦3,000 source consultation charge. The sample tenant's existing service-fee and VAT settings also affected its displayed total. Their tax treatment was outside this verification.
- Browser checks confirmed saved draft recovery after reload, an appended correction, a Laboratory request and result round-trip, and a signed ward note acknowledged by Nursing.
- The Pharmacy worklist received a clearly fictional, non-dispensable payload. The updated build rejected an identical pending prescription for the same encounter. Clinician approval of teaching prescriptions and dispensing or collecting payments on the new path were outside this verification.
- Demo role switches share IndexedDB on one browser. Separate-device worklists, live synchronization, server-side assignment policy, and reconnect conflict resolution need independent verification. Clinical demo edits use a local revision check and retain original signed entries. The demo does not provide inpatient bed reservation, laboratory sample handling or result amendments, a booking or external referral service, or a live clinical audit and retention policy.
- Follow-up, referral, admission and completion choices record intent. The existing Queue carries out admission, placement and visit closure. The demo does not create a booking or transmit an external referral.

## Nigerian requirements reviewed

- The Nigeria Data Protection Commission's GAID discusses sensitive-data safeguards, accountability, data minimisation, accuracy and retention. Its retention guidance calls for a documented policy consistent with applicable law. A live deployment still needs the facility's lawful-basis and confidentiality assessment, a data protection impact assessment where applicable, access controls, and an approved retention schedule. [NDPC GAID 2025](https://ndpc.gov.ng/wp-content/uploads/2025/07/NDP-ACT-GAID-2025-MARCH-20TH.pdf)
- The Medical and Dental Council of Nigeria publishes its Code of Medical Ethics. The linked PDF did not yield searchable text in this review. Specific professional requirements for electronic signatures, amendments, retention periods and local delegations require confirmation before release. [MDCN Code of Medical Ethics](https://www.mdcn.gov.ng/page/discipline/the-code-of-medical-ethics-in-nigeria)
- WHO's Medication Without Harm programme identifies transitions of care, polypharmacy and high-risk situations as priorities. The workflow keeps prescriber identity and prescription directions attached to the encounter and sends the prescription to Pharmacy for its own review. Clinical decision support and production prescribing safety need professional validation. [WHO Medication Without Harm](https://www.who.int/initiatives/medication-without-harm)
