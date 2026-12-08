import test from 'node:test'
import assert from 'node:assert/strict'
import { computeBill, taxClassRows } from '../src/lib/billing.js'
import { defaultHospitalConfig } from '../src/lib/hospital.js'
import { chargeTaxClass, defaultProductTaxClass, withTaxClass } from '../src/lib/tax.js'

// Chinedu Okeke's seeded bill: consultation + two drugs + levy = ₦5,600.
const chinedu = {
  type: 'outpatient',
  charges: [
    { id: 'ch_1a', type: 'consultation', label: 'Consultation, General outpatient', qty: 1, unitPrice: 3000 },
    { id: 'ch_1b', type: 'pharmacy', label: 'Artemether-Lumefantrine', qty: 1, unitPrice: 1200 },
    { id: 'ch_1c', type: 'pharmacy', label: 'Paracetamol 500mg', qty: 10, unitPrice: 90 },
  ],
}

test("Chinedu's bill totals ₦5,600 with ₦0 VAT", () => {
  const bill = computeBill(chinedu, defaultHospitalConfig())
  assert.equal(bill.subtotal, 5600)
  assert.equal(bill.vat, 0)
  assert.equal(bill.total, 5600)
  assert.deepEqual(taxClassRows(bill).map((row) => [row.key, row.amount]), [['zero_rated', 5100], ['exempt', 500]])
})

test('a standard-rated item still gets 7.5%', () => {
  const visit = { ...chinedu, charges: [...chinedu.charges, { id: 'x', type: 'pharmacy', label: 'Body lotion', qty: 2, unitPrice: 1000, taxClass: 'standard' }] }
  const bill = computeBill(visit, defaultHospitalConfig())
  assert.equal(bill.byClass.standard, 2000)
  assert.equal(bill.vat, 150)
  assert.equal(bill.total, 7750)
})

test('inclusive mode takes VAT out of standard-rated lines only', () => {
  const config = defaultHospitalConfig()
  config.vat = { ...config.vat, mode: 'inclusive' }
  const bill = computeBill({ ...chinedu, charges: [...chinedu.charges, { id: 'x', type: 'service', label: 'Gift shop', qty: 1, unitPrice: 1075, taxClass: 'standard' }] }, config)
  assert.equal(bill.vat, 75)
  assert.equal(bill.total, bill.subtotal)
})

test('defaults: medical charges zero-rated, levy exempt, retail products standard', () => {
  assert.equal(chargeTaxClass({ type: 'consultation' }), 'zero_rated')
  assert.equal(chargeTaxClass({ type: 'diagnostics' }), 'zero_rated')
  assert.equal(chargeTaxClass({ type: 'levy' }), 'exempt')
  assert.equal(chargeTaxClass({ type: 'pharmacy', taxClass: 'standard' }), 'standard')
  assert.equal(defaultProductTaxClass({ category: 'Antimalarials' }), 'zero_rated')
  assert.equal(defaultProductTaxClass({ category: 'Toiletries' }), 'standard')
})

test('migration assigns a class and keeps an existing choice', () => {
  assert.equal(withTaxClass({ id: 'a', category: 'Analgesics' }).taxClass, 'zero_rated')
  assert.equal(withTaxClass({ id: 'b', category: 'Analgesics', taxClass: 'standard' }).taxClass, 'standard')
})
