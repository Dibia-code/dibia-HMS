# Dibia HMS working rules

Read CLAUDE.md for application conventions and docs/UPGRADE_PLAN.md and docs/UPGRADE_PROGRESS.md for scope and progress.

- Integrate all changes through reviewed pull requests to main. No direct production pushes. Keep the legacy demo branch intact until the owner retires it.
- Target one main branch. Staff and staging run with demo mode off. Only demo-site enables VITE_HMS_DEMO_MODE=true. Sample demo records stay in the browser and the demo has no API proxy.
- Use a dedicated dibia-hms-staging project with independent database, Auth and credentials for staging only. Never reuse development or live values. Use fictional records and TEST payments. Hosted migrations may target verified dibia-hms-dev for development or the approved staging project for staging setup. Never inspect production.
- Run automated tests only against temporary local databases. Never point tests at staging. Keep credentials out of source, logs and chat.
- During transition, do not promote or change live sites before owner preview review and explicit go. Check the console and API deployment triggers too.
