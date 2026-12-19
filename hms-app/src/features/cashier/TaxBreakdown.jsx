import { naira } from '@/lib/format'
import { taxClassRows, vatLabel } from '@/lib/billing'

// Per-class subtotals and the VAT line for bills and receipts. VAT is charged on
// standard-rated lines only (lib/tax.js). Older receipts without a breakdown keep their single VAT line.
export function TaxBreakdown({ totals }) {
  if (!totals) return null
  const rows = taxClassRows(totals)
  if (!totals.byClass) return totals.vat > 0 ? <div><span>{vatLabel(totals)}</span><span>{naira(totals.vat)}</span></div> : null
  return (
    <>
      {rows.map((row) => <div key={row.key} className="tax-class-row"><span>{row.label} items</span><span>{naira(row.amount)}</span></div>)}
      <div><span>{totals.vat > 0 ? vatLabel(totals) : 'VAT (no standard-rated items)'}</span><span>{naira(totals.vat)}</span></div>
    </>
  )
}
