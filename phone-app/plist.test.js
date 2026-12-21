const test = require('node:test')
const assert = require('node:assert/strict')
const { createRequire } = require('node:module')

test('Expo Xcode tooling can round-trip XML settings using the patched plist dependency', () => {
  const fromPlugins = createRequire(require.resolve('@expo/config-plugins'))
  const fromXcode = createRequire(fromPlugins.resolve('xcode'))
  const plist = fromXcode('simple-plist')
  const settings = { CFBundleDisplayName: 'Dibia & Training', Flags: [true, false], Version: 1 }
  const xml = plist.stringify(settings)
  assert.deepEqual(plist.parse(xml), settings)
  assert.deepEqual(plist.parse(Buffer.from(xml)), settings)
})
