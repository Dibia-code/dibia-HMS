> Handoff from an earlier checkout. Recheck implementation assumptions against the current pilot, including phone-app and the training APK. Follow AGENTS.md and the current upgrade plan. Approved icons and optional PWA patch are in [play-handoff](play-handoff/).

# Dibia launch and rollout decisions

Read before scoping a release. These are product decisions and proposed activation triggers. Only mark a row shipped after checking the deployed behaviour. Record the date, owner, evidence and next unresolved issue here. Keep the first release small.

## First release

- Prioritise existing HMS workflows for the first facility. Rehearse [the visit flow](first-client-flow.md) with separate roles, synthetic data, loss of connectivity, reconnect and shared-device logout. Keep the clinical interface, Inter and existing status colours intact. Use C1, the five-pair cowrie and navy #081449 with white for branding. Dibia Sans remains a limited display prototype.
- Android is pending. Check Play Console ownership, existing application ID, signing setup and deployed HTTPS origin before creating a package. Evaluate a Trusted Web Activity for the existing PWA. Verify Digital Asset Links against the Play signing certificate, API routing, login redirects and offline recovery on device. Build a signed AAB. Check target API, privacy policy, account deletion, health declaration, data safety, screenshots and reviewer access with test data. Test on an internal track before widening distribution. A web build alone is insufficient.
- Release subsequent work in small increments. Test upgrades with queued offline writes before rollout. Keep a rollback path and ship Android package changes through Play.

## Agreed onboarding sequence

The current hospital registration is a combined owner and facility flow. Implement the following when revising registration. Keep existing clients able to sign in throughout migration.

1. Lead with Find care and keep Register your facility obvious on desktop and mobile. Also surface sign-in and personal records. Show real coverage, verified facts and source dates. No fabricated claims.
2. Let visitors search by facility name, location, website or registration number before sign-in. Show possible matches and branch addresses. Offer Claim this facility or Add missing facility. For already claimed sites offer staff access requests or ownership review.
3. Preserve the chosen facility ID or new-facility intent through personal sign-in or signup. Resume directly on return. Require authentication before edits and verify authority before granting management or publishing changes. Recheck claims server side to avoid duplicates and handle disputes.
4. One personal identity supports separate patient and professional contexts across facilities. Audit current tenant-bound auth first. Link staff invitations to memberships. Check role, branch and facility permissions on every request. Independently verify record ownership. Receiving care requires no login.
5. Review entry points one at a time. Cover public site, login, app launch, direct links, staff/admin invites and assisted onboarding. Offer optional private account activation at reception, check-in, consultation, pharmacy, diagnostics, cashier, receipts, discharge and QR codes. Later include appointment, result, prescription and referral links. Avoid patient information in links or notifications.

## Activate as demand appears

| Trigger | Next increment and acceptance check |
|---|---|
| Directory work begins | Give each facility a persistent database identity across free listings, connected software and Dibia HMS. Track claim, verification, branch, participation and freshness separately. Isolate public data from clinical and internal records. |
| Permitted sources identified | Seed unclaimed profiles from registries and official websites. Schedule daily change checks respecting rights and rate limits. Prefer conditional requests, structured parsing and deduplication. Retain source and last checked date per fact. Review conflicts, allow corrections and removal, never overwrite verified data silently. |
| Search misses or unclaimed results appear | One tap to request a facility, reusing name and location. No form or forced login. Confirm immediately, deduplicate, throttle abuse and suppress small counts. Never send search terms, symptoms or identities to facilities. Before outreach verify contact permissions, WhatsApp opt-in, frequency limits and opt-outs. |
| Enough trustworthy local coverage | Publish public facility pages and useful service/location pages. Include accurate structured data, canonical URLs and sitemaps. Exclude private routes. Avoid ranking guarantees. |
| A facility wants bookings on its own site | Keep the visitor on that site via embed, plugin or API. Route bookings to Dibia, the existing scheduler or both with a single authoritative calendar. Test simultaneous bookings, retries and cancellations. Offer optional migration without forcing it. |
| A partner keeps existing software | Assess authorised APIs, FHIR, exports, files and permitted read-only integrations. Where appropriate, pilot a facility-installed local agent using deterministic screen automation without direct database changes or recurring AI inference. Verify lawful scope, contracts and patient-data permissions separately from device access. Restrict windows and fields, audit, allow revocation, stop on screen changes. Encrypt local queues, deduplicate on reconnect and review conflicts. Budget maintenance and updates. |
| Reliable operational feeds exist | Publish approved availability for equipment, beds, hours, consultation slots, medicines and tests. Verify freshness per source. Fall back to contact to confirm after expiry or sync loss. Keep inventory counts and patient data private. |
| Notifications are introduced | Commission original, short, heartwarming sounds differentiated by event type. Offer mute, quiet hours, vibration and visual alternatives. Avoid revealing conditions or mimicking clinical alarms. Test accessibility and fatigue. |

## Professional identity and facility setup | Design checkpoint

When working on staff invitations, credentials or access, use [professional verification](professional-verification.md). Resume with the nursing leadership question, then delegated setup while approval is pending. No product changes shipped by this note.

## Pilot usability and migration

See [workflow review](workflow-review.md) for authority, credential exceptions, intake recovery, migration and record portability. Changes are under review.

## Station check-in and continuity decisions

- Browser first. Use ordinary HTTPS QR links from camera apps, Google Lens, Dibia web and phone. Keep manual search, queues and staff-assisted intake. No download required. Offer installation and opt-in private web reminders only on supported devices.
- Provide Show QR and Scan QR throughout staff workspaces. Facility, room, department and bed codes identify a location only. Use authenticated staff context, facility and branch scoping and revocable server identifiers before real use. Do not put patient data in codes. A printed QR or proximity alone never proves identity or authorises disclosure.
- Patients can preregister with a free digital Dibia ID. Reuse verified details with consent at a first facility visit. For a known authorised patient, scanning signals arrival. Reception verifies identity and confirms with one action. Keep facility registration billing separate, following the facility's own fee and timing settings. Never delay emergency triage. A companion can ask for help without identifying themselves as the patient.
- Keep consultation queue selection primary. Optional arrival prompts may indicate an expected patient, never reveal a chart based on proximity. Resolve a bed only against current authorised placements. Block ambiguous or stale placements and verify identity at bedside. Save drafts as staff type, scope recovery by worker, facility, branch, patient and visit, and keep unfinished work accessible in one tap.
- Public rehearsal uses synthetic data in one browser. Before real device-to-device updates, implement authenticated arrival delivery, identity checks, anti-replay, reliable offline reconciliation and independent privacy review. Test camera focus, speed and accessibility on low-cost devices. Target under one second after camera readiness. No speed guarantee.
- Optional physical cards may carry a one-time issue fee. Review a monthly maintenance fee only after defining ongoing benefits, cost, consent, cancellation and replacement terms. No card billing enabled. Digital ID, access to records and exports remain independent of card ownership and fees.
