# Staff and My Care preview handoff

The shared Cloudflare preview builds from dibia-workflow-review (PR 92, base dibia-pilot). The patient design also has a separate main-targeting PR 93 on patient/main-care-preview. These histories differ. A commit on one does not automatically reach the other.

## Working together

- Fetch dibia-workflow-review before starting and before pushing. Keep each change on its own topic branch or worktree. Integrate only the intended commits into the latest combined preview. Never replace the whole tree with another branch or force-push over someone else's work.
- The patient redesign owns the layout and copy under hms-app/src/features/care. Staff changes live in components/shell, features/departments and features/stations. Coordinate edits to MyCare.jsx, shared routes, lockfiles and phone-app before integration. Keep CSS scoped. Preserve the combined preview's PatientStation, summary download and FollowUp alongside the newest patient design. The older standalone Arrival rehearsal is not a replacement for the station handoff.
- The Cloudflare build runs stations.test.mjs and preview-handoff.test.mjs. If component boundaries change, update the checks alongside equivalent working features. Verify behaviour manually as well. A passing wiring test alone cannot prove visual layout or camera performance.
- Keep the clinical app, fictional preview, and personal app separate. No real patient information, payment or release from the preview. See launch-roadmap.md for activation decisions.

## Acceptance walkthrough

1. At /demo choose Receptionist. Show QR opens the facility or desk picker. Open the sample in a second tab in the same browser. Preserve /demo/care?station=Reception&desk=1 through the redesign. Try a returning sample and free first registration. Confirm one arrival and leave another pending. Emergency companions never become the patient. Cross-device delivery requires the future authenticated service.
2. At /demo/care check My Care, appointment follow-up, and summary download. Dibia ID and records remain free. Any facility registration charge follows facility rules. No automatic billing for physical cards.
3. Staff can read two optional wallet-size designs. Both have a camera-readable QR and printed reference. The contactless version adds an NFC URL record. In this preview only the fixed fictional sample is recognised. Test Web NFC on compatible hardware with permission, disabled NFC and a blocked camera. Preserve manual patient search. A card is a lookup aid only. Production requires a revocable opaque card reference, staff authorisation, patient verification and audit. Never embed medical history or use card possession as consent.
4. Verify More tasks at narrow and wide widths. Check direct department links, existing permissions, queue selection, ward placement checks and draft resume. Arrival notices must remain in document flow.

## Staff dashboard and station signs

Daily shortcuts use the union of assigned roles, restricted to the existing permitted navigation list. The rest of that list remains searchable and accessible under More tasks. Department discovery follows the department service read and review gates. The server remains authoritative. Keep View as directly visible with a dropdown arrow, separate from actual staff handover. Test denied access and mixed roles when revising navigation.

Show QR chooses the current station and offers an A4 sign for the selected desk. Beds use the ward placement picker. Preview signs are for fictional tests only. Before issuing real signs, bind the facility, service and station to a verified server entry, use a stable production domain, test printed codes at distance, and keep manual registration available. Never use a patient name as a sign label.


## Design and clinical request checks

Before UI edits, fetch the current review and pilot branches and check the latest AGENTS.md, CLAUDE.md, design references and this handoff. Preserve the clinical tokens, visible urgency labels, compact controls and in-flow alerts on staff screens. Keep personal styles scoped to My Care.

In the fictional staff demo, send a consult to Whole team or a named doctor. The audience is limited to eligible doctors in the branch under the configured department and unit lists. Without a roster the sample uses all eligible branch doctors. Confirm receipt before advice or send advice directly. Handover acceptance transfers responsibility. Consult receipt does not. Check concurrent acceptance and role changes. Browser tabs share refresh signals only. Live rollout requires server-side membership, atomic acceptance, delivery, escalation and audit.
