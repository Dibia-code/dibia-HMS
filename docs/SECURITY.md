# Pilot security status

Do not use real patient data before an independent human security assessment and remediation. No release with open high or critical findings. Clinical or financial changes require regression tests. Resolve major and critical CodeRabbit reviews or document the disposition.

The pull request workflow requests full-history redacted Gitleaks, OSV dependency checks and Semgrep. CodeRabbit configuration requires its GitHub app or authenticated CLI. Installation, plan, actual results and required branch checks remain unverified. Require all three scan jobs and review in GitHub before merging. A missing scan is not a pass.

Existing controls to verify include Supabase tenant policies, staff permission checks in backend/src/policy.js and operation IDs in supabase-sync.js. Demo records are browser-local. Open tests include role denials, patient and hospital isolation, login throttling and lockout, upload limits and type validation, injection resistance and log/error redaction. No backend testing before approved development migrations.
