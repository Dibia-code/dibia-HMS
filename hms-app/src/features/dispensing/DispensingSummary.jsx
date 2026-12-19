import { Button, Modal } from '@/components'
import { formatDateTime } from '@/lib/format'

export function DispensingSummary({ rx, records, plans, balance, hospital, onClose }) {
  return (
    <Modal wide title="Dispensing summary" onClose={onClose} labelledBy="dispensing-summary-title"
      actions={<><Button variant="ghost" icon="printer" onClick={() => window.print()}>Print summary</Button><Button onClick={onClose}>Done</Button></>}>
      <div id="receipt-print">
        <h2>{hospital?.name} · Dispensing summary</h2>
        <p>{rx.patientName} · {rx.dibiaId} · Visit {rx.visitNo}</p>
        <dl>
          <dt>Prescribing clinician</dt>
          <dd>{rx.prescriber?.trim() || 'See original prescription'}</dd>
          <dt>Prescription recorded</dt>
          <dd>{formatDateTime(rx.createdAt)}</dd>
        </dl>
        {plans.map(({ line, billed, sellable, flags, product }) => {
          const supplies = records.filter((record) => record.lineId === line.id)
          const supplied = line.dispensedQty || 0
          const outstanding = Math.max(0, line.qty - supplied)
          const billedQty = Math.min(outstanding, billed.reduce((sum, charge) => sum + Number(charge.qty), 0))
          const unbilledQty = outstanding - billedQty
          const unavailableQty = Math.max(0, unbilledQty - Math.max(0, sellable - billedQty))
          const safetyHold = flags.length > 0
          return (
            <section key={line.id} className="mb-2">
              <strong>{line.drugName}</strong>
              <div>{[line.dose, line.frequency, line.duration].filter(Boolean).join(' · ') || 'See original prescription for directions'}</div>
              <div>Prescribed {line.qty} · Supplied {supplied}</div>
              {supplies.map((record) => <div key={record.id}>{record.drugName} · Supplied {record.qty}{record.returnedQty > 0 && ` · Returned ${record.returnedQty}`}</div>)}
              {line.status === 'cancelled' ? <strong>Cancelled</strong> : outstanding > 0 && (
                <>
                  {billedQty > 0 && (
                    <div>{billedQty} billed at this facility · {balance === 0 ? 'Visit bill settled. Check with Pharmacy for pickup.' : balance == null ? 'Payment status unavailable. Check with the cashier.' : 'Awaiting cashier payment'}</div>
                  )}
                  {safetyHold ? (
                    <strong>Withheld pending safety review. Contact the prescriber before obtaining this medicine.</strong>
                  ) : (
                    <>
                      {unbilledQty > unavailableQty && <div>{unbilledQty - unavailableQty} available here · Not yet supplied</div>}
                      {unavailableQty > 0 && <div>{unavailableQty} unavailable here and not billed · Present the original prescription at another pharmacy</div>}
                    </>
                  )}
                  {product?.controlled && <div>Controlled medicine · Present the original prescription with the required prescriber sign-off.</div>}
                </>
              )}
            </section>
          )
        })}
        <p>Bring this summary and the original prescription to another pharmacy for items marked unavailable. This summary records dispensing and billing status.</p>
      </div>
    </Modal>
  )
}
