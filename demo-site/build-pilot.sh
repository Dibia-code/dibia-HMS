#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
case "${CF_PAGES_BRANCH:-}" in
  dibia-pilot|dibia-workflow-review) ;;
  *) exit 1 ;;
esac
tmp=$(mktemp -d)
npm ci --prefix phone-app --ignore-scripts --no-audit --no-fund
npm ci --prefix hms-app --no-audit --no-fund
node --test hms-app/test/demo-login.test.mjs hms-app/test/handoff.test.mjs hms-app/test/staff-home.test.mjs hms-app/test/stations.test.mjs hms-app/test/preview-handoff.test.mjs
VITE_HMS_DEMO_MODE=true npm run build --prefix hms-app -- --outDir dist-browser --emptyOutDir
node hms-app/scripts/demo-cards.mjs hms-app/dist-browser
python3 demo-site/package-pilot.py hms-app/dist-browser "$tmp/pilot.zip"
mkdir pilot-dist
python3 -m zipfile -e "$tmp/pilot.zip" pilot-dist
