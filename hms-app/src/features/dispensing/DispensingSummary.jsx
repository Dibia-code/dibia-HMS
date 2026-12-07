import { Button, Modal } from '@/components'
import { formatDateTime } from '@/lib/format'

export function DispensingSummary({ rx, records, flagsByLine, hospital, onClose }) {
  return (
    <Modal wide title="Dispensing summary" onClose={onClose} labelledBy="dispensing-summary-title"
      actions={<><Button variant="ghost" icon="printer" onClick={() => window.print()}>Print summary</Button><Button onClick={onClose}>Done</Button></>}>
      <div id="receipt-print">
        <h2>{hospital?.name} · Dispensing summary</h2>
        <p>{rx.patientName} · {rx.dibiaId} · Visit {rx.visitNo}</p>
        <p>Prescriber {rx.prescriber || 'on original prescription'} · {formatDateTime(rx.createdAt)}</p>
        {rx.lines.map((line) => {
          const supplies = records.filter((record) => record.lineId === line.id)
          const outstanding = Math.max(0, line.qty - (line.dispensedQty || 0))
          const safetyReview = outstanding > 0 && flagsByLine[line.id]?.length > 0
          return (
            <section key={line.id} className="mb-2">
              <strong>{line.drugName}</strong>
              <div>{[line.dose, line.frequency, line.duration].filter(Boolean).join(' · ') || 'As directed'}</div>
              <div>Prescribed {line.qty} · Supplied {line.dispensedQty || 0} · {line.status === 'cancelled' ? 'Cancelled' : `Outstanding ${outstanding}`}</div>
              {supplies.map((record) => <div key={record.id}>{record.drugName} · Supplied {record.qty}{record.returnedQty > 0 && ` · Returned ${record.returnedQty}`}</div>)}
              {line.status !== 'cancelled' && safetyReview && <strong>Withheld from this supply pending safety review. Contact the prescriber.</strong>}
            </section>
          )
        })}
        <p>Present the original prescription when asking another pharmacy to fill outstanding items.</p>
      </div>
    </Modal>
  )
}
