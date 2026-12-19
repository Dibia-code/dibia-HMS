import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { hmsDemoModeEnabled, hmsBackendAuthEnabled } from '../src/lib/runtimeMode.js'

test('live URLs cannot opt into guest accounts', () => {
  globalThis.window = { location: { pathname: '/demo', search: '?demo=1' } }
  try {
    assert.equal(hmsDemoModeEnabled(), false)
    assert.equal(hmsBackendAuthEnabled(), true)
    assert.equal(hmsDemoModeEnabled('false'), false)
  } finally { delete globalThis.window }
})
test('public demo stays offline across routes', () => {
  assert.equal(hmsDemoModeEnabled('true'), true)
  assert.equal(hmsBackendAuthEnabled('true'), false)
  const wrapper = JSON.parse(readFileSync(new URL('../../demo-site/package.json', import.meta.url)))
  assert.match(wrapper.scripts.build, /VITE_HMS_DEMO_MODE=true npm run build/)
})
