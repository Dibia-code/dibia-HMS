# demo-site

Vercel root directory for **dibia-hms-demo** (https://dibia-hms-demo.vercel.app/demo), the public, browser-only demo shared with prospective clients.

- Built from GitHub `Dibia-code/dibia-HMS`, production branch `review/clinical-and-cashier-workflows`. Pushing to that branch redeploys the demo.
- `npm run build` builds `../hms-app` and runs `hms-app/scripts/prepare-demo-deploy.mjs --out ../demo-site/dist` (adds the `/` → `/demo` redirect).
- This folder's `vercel.json` deliberately has **no `/api` proxy**. `hms-app/vercel.json` proxies `/api` to the production backend; the demo must never do that. After every deploy, `https://dibia-hms-demo.vercel.app/api/health` must return 404.
- Deploys from `main` are disabled here (`git.deploymentEnabled.main = false`).
