import { useEffect, useRef, useState } from 'react'
import { Button, Pill } from '@/components'
import { outcomes } from '../../../../backend/src/ward-chart.js'
import { ActualTime, Note, WardField, WardForm, OrderForm } from './WardForms'
import { authorAt, countdown, formatWAT, fromWAT, medicationRows, prnNextTime } from './wardTiming'

const modes = { once: 'One-off', scheduled: 'Scheduled', prn: 'PRN' }
const filterOptions = ['All scheduled doses', 'Due and overdue', 'Upcoming', 'Recorded outcomes']
const tone = (status) => ({ due: 'pending', overdue: 'critical', given: 'active', upcoming: 'info' }[status] || 'neutral')
export default function WardMedications({ chart, orders, clock, disabled, save, medicationEnabled, patientSupplyEnabled }) {
  const [filter, setFilter] = useState(filterOptions[0])
  const [selected, setSelected] = useState('')
  const formLocation = useRef(null)
  useEffect(() => {
    formLocation.current?.querySelector('select')?.focus()
  }, [selected])
  const clinical = chart.access.doctor || chart.access.nurse
  if (!clinical) return null
  const administrations = chart.events.filter((entry) => entry.kind === 'administration')
  const rows = medicationRows(orders, chart.events, clock)
  const selectedRow = rows.find((row) => row.key === selected && !row.record)
  const chosen = selectedRow?.order || orders.find((order) => order.id === selected && order.mode === 'prn')
  const visible = rows.filter(({ state, record }) => filter === filterOptions[0] ||
    (filter === filterOptions[1] && ['due', 'overdue'].includes(state)) ||
    (filter === filterOptions[2] && state === 'upcoming') || (filter === filterOptions[3] && record))
  return <>
    <section className="ward-panel" aria-labelledby="ward-meds">
      <div className="ward-heading">
        <h3 id="ward-meds">Medication administration chart</h3>
        <WardField label="Scheduled doses"><select value={filter} onChange={(event) => setFilter(event.target.value)}>
          {filterOptions.map((option) => <option key={option}>{option}</option>)}
        </select></WardField>
      </div>
      {!medicationEnabled && <p>Medication charting is awaiting facility approval.</p>}
      {!visible.length ? <p>No scheduled doses match this view.</p> : <div className="ward-table" role="region" aria-label="Scheduled medication doses" tabIndex="0">
        <table>
          <thead><tr><th scope="col">Medicine / order</th><th scope="col">Due (WAT)</th><th scope="col">Status</th><th scope="col">Outcome or action</th></tr></thead>
          <tbody>{visible.map(({ key, order, record, dueAt, state }) => <tr key={key}>
            <td><strong>{order.medicine}</strong><br />{order.dose} · {order.route}<br /><small>{modes[order.mode]} · {order.source === 'patient' ? 'Patient supply' : 'Hospital supply'}</small></td>
            <td>{formatWAT(dueAt)}{!record && order.state === 'active' && <small className="ward-block">{countdown(dueAt, clock)}</small>}</td>
            <td><Pill tone={tone(state)}>{state}</Pill></td>
            <td>{record ? <>{formatWAT(record.actualAt)}<small className="ward-block">{authorAt(record)}</small>{record.note && <small className="ward-block">{record.note}</small>}</> :
              chart.access.nurse && medicationEnabled && clock >= Date.parse(dueAt) - order.earlyMinutes * 60000 &&
                <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setSelected(key)}>Record outcome</Button>}</td>
          </tr>)}</tbody>
        </table>
      </div>}
      {chosen && chart.access.nurse && medicationEnabled && <div ref={formLocation}><WardForm key={selected} title={`Record outcome · ${chosen.medicine}`}
        blocked={disabled} submit="Sign administration outcome" onSave={async (values) => {
          const saved = await save({ ...values, kind: 'administration', orderId: chosen.id, dueAt: selectedRow?.dueAt, actualAt: fromWAT(values.actualAt) })
          if (saved) setSelected('')
          return saved
        }}>
        <p>{chosen.dose} · {chosen.route} · {selectedRow ? formatWAT(selectedRow.dueAt) : chosen.indication}</p>
        <WardField label="Outcome"><select name="outcome" required defaultValue="">
          <option value="">Select outcome</option>
          {outcomes.filter((outcome) => (outcome !== 'given' || chosen.state === 'active') &&
            (outcome !== 'omitted' || chosen.mode !== 'prn')).map((outcome) => <option key={outcome}>{outcome}</option>)}
        </select></WardField>
        <ActualTime clock={clock} />
        <Note label="Reason for non-given outcome, late dose or PRN indication" required={false} />
      </WardForm></div>}
    </section>
    <section className="ward-panel">
      <h3>Medication orders</h3>
      {!orders.length && <p>No ward medication orders.</p>}
      {orders.map((order) => {
        const history = administrations.filter((entry) => entry.orderId === order.id)
          .sort((left, right) => right.actualAt.localeCompare(left.actualAt))
        const last = history.find((entry) => entry.outcome === 'given')
        const next = order.mode === 'prn' ? prnNextTime(order, history, clock) : null
        const source = chart.events.find((entry) => entry.kind === 'reconciliation' && entry.id === order.reconciliationId)
        return <div className="ward-record" key={order.id}>
          <h4>{order.medicine} · {modes[order.mode]} <Pill tone={tone(order.state)}>{order.state}</Pill></h4>
          <p>{order.dose} · {order.route} · {order.source === 'patient' ? 'Patient supply' : 'Hospital supply'}</p>
          {source && <p>Supply verification: {source.medicine} · {formatWAT(source.actualAt)}</p>}
          <small>{authorAt(order)}</small>
          {order.mode === 'prn' && <>
            <p>{order.indication} · At least {order.interval} min between doses · Up to {order.maxDoses} doses in 24h</p>
            {order.state === 'active' && <p>{next > clock ? 'Timing limit until ' + formatWAT(new Date(next).toISOString()) :
              'Timing limits open · confirm indication and signed order'}</p>}
            <p>{last ? `Last given ${formatWAT(last.actualAt)}` : 'No given doses recorded'}</p>
            {history.length > 0 && <ul>{history.map((entry) => <li key={entry.id}>
              {entry.outcome} · {formatWAT(entry.actualAt)} · {entry.note} · {authorAt(entry)}
            </li>)}</ul>}
            {chart.access.nurse && medicationEnabled && order.state === 'active' &&
              <Button size="sm" variant="secondary" disabled={disabled} onClick={() => setSelected(order.id)}>Record PRN outcome</Button>}
          </>}
          {chart.access.doctor && chart.current && medicationEnabled && order.state !== 'stopped' &&
            <details className="ward-details"><summary>Change order status</summary>
              <WardForm title="Order status" blocked={disabled} submit="Sign status change" onSave={(values) =>
                save({ ...values, kind: 'order-state', orderId: order.id })}>
                <WardField label="New status"><select name="state">
                  <option value={order.state === 'active' ? 'held' : 'active'}>{order.state === 'active' ? 'Hold' : 'Resume'}</option>
                  <option value="stopped">Stop</option>
                </select></WardField>
                <Note label="Reason for change" />
              </WardForm>
            </details>}
        </div>
      })}
      {chart.access.doctor && chart.current && medicationEnabled && <details className="ward-details">
        <summary>Write medication order</summary>
        <OrderForm disabled={disabled} onSave={save} patientSupplyEnabled={patientSupplyEnabled}
          reconciliation={chart.events.filter((entry) => entry.kind === 'reconciliation')} />
      </details>}
    </section>
  </>
}
