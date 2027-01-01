# Dibia HMS working rules

Read CLAUDE.md for application conventions and docs/UPGRADE_PLAN.md and docs/UPGRADE_PROGRESS.md for scope and progress.
For shared pilot or My Care work, read docs/preview-handoff.md before changing staff or patient screens.

- Integrate all changes through reviewed pull requests to main. No direct production pushes. Keep the legacy demo branch intact until the owner retires it.
- Target one main branch. Staff and staging run with demo mode off. Only demo-site enables VITE_HMS_DEMO_MODE=true. Sample demo records stay in the browser and the demo has no API proxy.
- Owner decision on 19 December 2026 supersedes separate staging. Do not create another project. Use dibia-hms-dev in London for development and the isolated dibia_training_v1 tenant on dibia-staging-api. Store the four hosted development values only on that protected Render staging service. Never use real patient data or money. No access to the live database.
- Run automated tests only against temporary local databases. Never point tests at staging. Keep credentials out of source, logs and chat.
- During transition, do not promote or change live sites before owner preview review and explicit go. Check the console and API deployment triggers too.

## Standing financial policy while Dibia is pre-revenue

- The operating budget for any new spend is zero. Never incur a charge or enter a payment commitment without explicit owner approval. This includes one-off fees, recurring subscriptions, usage fees, storage, traffic, build minutes, seats, support and taxes.
- Before provisioning or scaling, check current official terms, organization plan, existing usage, hard caps and quoted cost. Record the evidence and date. A zero base price alone is insufficient. Decline trials with automatic conversion, paid overflow, automatic upgrades and unknown costs. Stop at free limits and investigate genuinely free alternatives. Never evade quotas, pause another project or share environments to obtain capacity.
- Confirm commercial rights, security, data location, retention and training terms. Never trade confidentiality or isolation for cost. Keep paid inference disabled. Prefer local, bounded and optional features that fail safely when resources run out.
- Keep portable migrations, interchangeable providers and documented upgrade paths. Once revenue begins, measure demand and present an itemized proposal for owner approval before switching.
