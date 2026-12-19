import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
test('staging cannot start under default configuration', async()=>{
 await assert.rejects(import('./install.js'),/Invalid staging configuration/)
})
test('only staging API, no guest mode and visible test label',()=>{
 const read = p=>readFileSync(new URL('../../'+p,import.meta.url),'utf8')
 assert.equal(JSON.parse(read('staging-site/vercel.json')).rewrites[0].destination,'https://dibia-staging-api.onrender.com/:path*')
 assert.match(read('staging-site/package.json'),/VITE_HMS_DEMO_MODE=false/)
 assert.match(read('hms-app/src/main.jsx'),/TEST PAYMENTS/)
})
