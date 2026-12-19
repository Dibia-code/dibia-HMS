// Prepares the static bundle served at https://dibia-hms-demo.vercel.app.
//
// Normal path: the `dibia-hms-demo` Vercel project builds from GitHub with root directory
// `demo-site/`, whose build runs this script with `--out ../demo-site/dist`. demo-site/vercel.json
// holds the SPA rewrites (and no /api proxy).
//
// Manual fallback (no --out): copies dist into dist-demo/ with its own vercel.json, for
//   npm run build && node scripts/prepare-demo-deploy.mjs
//   cd dist-demo && vercel link --yes --project dibia-hms-demo --scope dibia && vercel deploy --prod
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const app = fileURLToPath(new URL('..', import.meta.url))
const dist = process.argv.includes("--out") ? `${app}dist-browser` : `${app}dist`
const outFlag = process.argv.indexOf('--out')
const out = outFlag > -1 ? resolve(app, process.argv[outFlag + 1]) : `${app}dist-demo`
if (!existsSync(`${dist}/index.html`)) throw new Error('Run `npm run build` first: dist/index.html is missing.')

// Keep the Vercel project link (dist-demo/.vercel) between runs.
const link = existsSync(`${out}/.vercel/project.json`) ? readFileSync(`${out}/.vercel/project.json`, 'utf8') : null
rmSync(out, { recursive: true, force: true })
cpSync(dist, out, { recursive: true })
if (link) {
  mkdirSync(`${out}/.vercel`, { recursive: true })
  writeFileSync(`${out}/.vercel/project.json`, link)
}

const redirect = '<script>if (location.pathname === "/") location.replace("/demo")</script>'
const indexPath = `${out}/index.html`
const html = readFileSync(indexPath, 'utf8')
if (!html.includes(redirect)) {
  if (!html.includes('</head>')) throw new Error('No document head for demo redirect')
  // Both the redirect and destination are fixed literals. No request data enters the script.
  // nosemgrep: javascript.lang.security.audit.unknown-value-with-script-tag.unknown-value-with-script-tag
  writeFileSync(indexPath, html.replace('</head>', redirect + '</head>'))
}
// The public demo is browser-only: fictional Demo Hospital data stays in each visitor's
// IndexedDB. Deliberately do NOT copy hms-app/vercel.json, whose /api rewrite points at the
// production backend (Supabase). /api/* must stay a 404 on the demo.
if (outFlag === -1) writeFileSync(`${out}/vercel.json`, `${JSON.stringify({
  $schema: 'https://openapi.vercel.sh/vercel.json',
  headers: [{ source: '/build-info.json', headers: [{ key: 'Cache-Control', value: 'no-store, max-age=0' }] }],
  rewrites: [{ source: '/:path((?!api/).*)', destination: '/index.html' }],
}, null, 2)}\n`)
console.log(`Demo bundle ready in ${out}`)
