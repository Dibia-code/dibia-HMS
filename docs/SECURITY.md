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
