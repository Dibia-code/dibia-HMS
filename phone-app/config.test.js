const {test}=require('node:test')
const assert=require('node:assert/strict')
const {expo}=require('./app.json')
test('training package is separate, backup is off and no remote code updates run',()=>{
  assert.equal(expo.android.package,'app.dibia.training')
  assert.equal(expo.android.allowBackup,false)
  assert.equal(expo.updates.enabled,false)
  assert.equal(expo.android.blockedPermissions.includes('android.permission.RECORD_AUDIO'),true)
  assert.equal(expo.android.permissions,undefined)
})
test('requires SQLCipher in native builds',()=>assert.ok(expo.plugins.some(([name,options])=>name==='expo-sqlite' && options.useSQLCipher)))
test('native startup protects the workspace and only public help releases capture',()=>{
 const read=require('node:fs').readFileSync
 const source=read(__dirname+'/App.tsx','utf8')
 assert.match(read(__dirname+'/native-training.cjs','utf8'),/FLAG_SECURE/)
 assert.equal(source.match(/allowScreenCaptureAsync\(/g).length,1)
 assert.match(source,/if\(!help\)return[^]*?allowScreenCaptureAsync\('workspace'\)/)
 assert.match(source,/await preventScreenCaptureAsync\('workspace'\)\s*setHelp\(false\)/)
})
