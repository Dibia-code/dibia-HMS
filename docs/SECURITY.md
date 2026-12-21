# Pilot security status

Do not use real patient data before an independent human security assessment and remediation. No release with open high or critical findings. Clinical or financial changes require regression tests. Resolve major and critical CodeRabbit reviews or document the disposition.

The pull request workflow requests full-history redacted Gitleaks, OSV dependency checks and Semgrep. CodeRabbit configuration requires its GitHub app or authenticated CLI. Installation, plan, actual results and required branch checks remain unverified. Require all three scan jobs and review in GitHub before merging. A missing scan is not a pass.

Existing controls to verify include Supabase tenant policies, staff permission checks in backend/src/policy.js and operation IDs in supabase-sync.js. Demo records are browser-local. Open tests include role denials, patient and hospital isolation, login throttling and lockout, upload limits and type validation, injection resistance and log/error redaction. No backend testing before approved development migrations.

## Scribe privacy and costs

External transcription is blocked. AI_SCRIBE_ENABLED and AI_BILLING_ENABLED default off. The draft is unmounted. Browser speech must process locally. Never transmit names, phone numbers, addresses or identifiers. Pattern masking cannot guarantee anonymity. Sending patient conversations to any AI provider outside Nigeria requires legal approval and patient consent before any real use. Require a reviewed de-identification path before enabling service. Use fictional cases for tests.

Budget example per doctor, 20 notes/day for 22 days, 2,000 input and 500 output tokens per note. At 880,000 input and 220,000 output tokens per month, excluding retries, caching, extra reasoning, taxes and currency conversion:

| Model | USD per million input / output | USD per month |
|---|---|---|
| Claude Opus 5.5 | 4 / 20 | 7.92 |
| Claude Sonnet 5.5 | 2 / 10 | 3.96 |

Source is the published [December 11 provider catalog](https://unpkg.com/@earendil-works/pi-ai@1.10.0/dist/providers/data/anthropic.json). Direct access to [Anthropic pricing](https://platform.claude.com/docs/en/about-claude/pricing) was blocked. Reconfirm before budgeting. These are estimates, not approved doctor fees. Disabled usage costs zero.

## PR 1 scan triage

The sole Gitleaks exception identifies a single historical line in b9c3bac. It supplies the ward walkthrough's browser storage key to localStorage.getItem and setItem. It carries no authentication authority. No file or rule is exempted globally.

Semgrep flagged a disabled certificate check in the transfer utility. It now requires the bundled CA. Two other findings concerned a constant root redirect and a public verification key constructed from GitHub's fixed JWKS endpoint. The redirect takes no visitor input. OIDC verification pins RS256, issuer, audience, repository ID, main workflow and schedule event.

OSV flagged body-parser, brace-expansion, cross-spawn, fast-uri, glob, js-yaml, minimatch and qs. Keep the merge blocked pending rescan and remediation.

## Review status and stage boundaries

CodeRabbit configuration is committed in .coderabbit.yaml. PR 1 had no CodeRabbit review or check at inspection. The GitHub app's installation and entitlement could not be verified, and no authenticated CodeRabbit CLI was available. A repository owner must enable the app for this repository or supply authorized CLI access before this review can be counted. Automated scanners do not replace an independent assessment.

Only the staging API is permitted to receive the London connection settings. The staging staff tenant shares development infrastructure. The test console never receives an unrestricted platform token. Its browser fixtures do not administer the shared Supabase project. Protect the account handoff outside Git and rotate the staging seed in coordination with account reprovisioning. Local integration runs inside an isolated network namespace with temporary storage. Never run the test harness against a hosted project.

## Restricted remote access · proposed only

The [remote access consent model](REMOTE_ACCESS.md) requires legal review under the Nigeria Data Protection Act 2023 and applicable clinical confidentiality rules before real use. Counsel must confirm the validity and withdrawal of registration consent without a patient tap, care consequences of revocation, remote prescribing, dual authorisation for sensitive results, ethics review and de-identification, capacity and guardians, access-history retention and the limited location checks. A notification does not establish consent. Complete a privacy impact assessment and test denial, revocation, device capture protection and audit completeness before rollout. Owner approval is required before implementation.
