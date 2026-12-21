import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8')
test('PWA keeps API and console navigation out of offline fallback',()=>{
 const config=read('vite.config.js')
 assert.ok(config.includes("display: 'standalone'"))
 assert.ok(config.includes('navigateFallbackDenylist'))
 assert.ok(config.includes('/^\\/api') && config.includes('/^\\/console'))
})
test('report print is scoped to A4 and leaves specimen labels and receipts independent',()=>{
 assert.match(read('src/features/reports/reports.css'),/@page dibiaReport\s*\{\s*size: A4 landscape/)
 assert.match(read('src/features/reports/ReportsPage.jsx'),/Print A4/)
 assert.match(read('src/features/diagnostics/DiagnosticsPage.jsx'),/Print specimen label/)
 assert.match(read('src/lib/hardware.js'),/printReceiptToUsb/)
})
