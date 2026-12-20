# Proposed integration | production held

Merge only after the owner confirms automatic production deploys are held on all three Vercel projects and the live Render service. Then build previews from main. Production switching requires separate owner approval (“go”). Disable automatic production promotion for staff, console and API before merging, and verify the hold. Keep the current demo deployment until approved.

CLAUDE.md and AGENTS.md now route development through PRs to main. The target demo uses main with demo mode on. Staging uses an isolated training tenant of London dibia-hms-dev through dibia-staging-api only. Production is out of scope. Tests require disposable local databases.

Staff builds from hms-app and console from console-app. Only the demo-site wrapper enables VITE_HMS_DEMO_MODE=true, prepares a static build and redirects to /demo. Remove the demo project's main deployment exclusion only once automatic promotion is held. Staging needs its own API with demo disabled.

After merge, fetch origin, branch from origin/main and port only outstanding changes. For review/diagnostics, reconcile d8d2b74 in repository.js, demoData.js, DiagnosticsPage.jsx and ClinicalVisit.jsx. Keep both lab order paths. Do not delete branches.

## Rollback

In Vercel, select team Dibia, open each affected project, select Deployments, find the exact deployment below, open its menu, choose Instant Rollback (or Promote to Production for an older retained deployment), verify the URL and confirm. Repeat separately for each changed project. Check staff sign-in, demo guest access and demo /api/health returning 404. This does not roll back a database or Render.

| Project | Retain deployment | Git tag |
|---|---|---|
| dibia-hms | dpl_AavsscKiPNUSExTHNs8xRazzFktt | before-merge-main |
| dibia-hms-demo | dpl_H5faLXUJF8M6HreWdbTF1awCKpt1 | before-merge-demo |
| dibia-hms-cpjv | dpl_4x3pYZAcEMr8Am7Ge2PmKpgiCA77 | before-merge-main |

For a source rollback, create a branch from the current main, revert the integration merge with git revert -m 1 MERGE_SHA if merged with a merge commit, compare against before-merge-main and submit a reviewed PR. Use before-merge-demo to rebuild the original demo separately if its deployment is unavailable. Never force-push.
