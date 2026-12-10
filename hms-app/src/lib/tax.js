// VAT tax classes for bill lines and price-list items.
//
// Nigeria Tax Act 2025 (in force from 1 January 2026) zero-rates medical services and
// medical and pharmaceutical products. So consultations, clinical services, lab tests,
// bed days, drugs and consumables default to zero-rated, and only lines in the
// standard class carry VAT (default 7.5%). These are defaults: the facility's
// accountant confirms the classification of each item and can change it.

export const TAX_CLASSES = {
  zero_rated: { label: 'Zero-rated', short: '0%' },
  exempt: { label: 'Exempt', short: 'Exempt' },
  standard: { label: 'Standard', short: 'Std' },
}
export const TAX_CLASS_KEYS = Object.keys(TAX_CLASSES)
export const DEFAULT_STANDARD_RATE = 7.5

const isTaxClass = (value) => TAX_CLASS_KEYS.includes(value)

// Bill line types that are medical by nature. The levy is a facility charge, not a
// supply of goods or services, so it defaults to exempt (outside VAT).
const CHARGE_TYPE_CLASS = {
  consultation: 'zero_rated',
  pharmacy: 'zero_rated',
  diagnostics: 'zero_rated',
  lab: 'zero_rated',
  bed: 'zero_rated',
  surgery: 'zero_rated',
  service: 'zero_rated',
  levy: 'exempt',
}

// Product categories that are retail rather than medical. Accountant to confirm.
const RETAIL_CATEGORY = /\b(cosmetic|toiletr|beverage|drink|snack|food|confection|stationery|retail|household|beauty|perfume|fragrance|souvenir|gift)/i

export function defaultProductTaxClass(product) {
  return RETAIL_CATEGORY.test(String(product?.category || '')) ? 'standard' : 'zero_rated'
}

export function productTaxClass(product) {
  return isTaxClass(product?.taxClass) ? product.taxClass : defaultProductTaxClass(product)
}

export function chargeTaxClass(charge) {
  if (isTaxClass(charge?.taxClass)) return charge.taxClass
  return CHARGE_TYPE_CLASS[charge?.type] || 'zero_rated'
}

// Migration helper: give every price-list item a tax class, leaving existing choices alone.
export function withTaxClass(product) {
  return isTaxClass(product?.taxClass) ? product : { ...product, taxClass: defaultProductTaxClass(product) }
}

const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100

// VAT on the standard-rated lines only, with a subtotal per class.
// `mode` 'inclusive' means standard-rated prices already include VAT.
export function vatBreakdown(lines, { enabled = true, rate = DEFAULT_STANDARD_RATE, mode = 'exclusive' } = {}) {
  const byClass = Object.fromEntries(TAX_CLASS_KEYS.map((key) => [key, 0]))
  for (const line of lines) byClass[line.taxClass] = round2(byClass[line.taxClass] + (Number(line.amount) || 0))
  const vatRate = enabled ? Number(rate) || 0 : 0
  const standard = byClass.standard
  const inclusive = mode === 'inclusive'
  const vat = inclusive ? round2(standard - standard / (1 + vatRate / 100)) : round2((standard * vatRate) / 100)
  return { byClass, vatRate, vatMode: inclusive ? 'inclusive' : 'exclusive', vat }
}
