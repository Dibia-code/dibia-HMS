# Dibia HMS working rules

Read CLAUDE.md for application conventions and docs/UPGRADE_PLAN.md and docs/UPGRADE_PROGRESS.md for scope and progress.

- Integrate all changes through reviewed pull requests to main. No direct production pushes. Keep the legacy demo branch intact until the owner retires it.
- Target one main branch. Staff and staging run with demo mode off. Only demo-site enables VITE_HMS_DEMO_MODE=true. Sample demo records stay in the browser and the demo has no API proxy.
- Staging uses fictional records, test payments only and dibia-hms-dev (London). Until the owner explicitly changes this rule, this is the only hosted project permitted for migrations. Never inspect other databases.
- Run automated tests only against temporary local databases. Never point tests at staging. Keep credentials out of source, logs and chat.
- During transition, do not promote or change live sites before owner preview review and explicit go. Check the console and API deployment triggers too.
