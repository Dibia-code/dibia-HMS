// What the chart shows, in plain words (rules in lib/vitalsChart.js; no AI), plus how to read it.
export function ChartReading({ items, legend, title = 'What the chart shows' }) {
  if (!items.length) return null
  return <div className="chart-reading">
    <h4>{title}</h4>
    <ul>{items.map((item) => <li key={item.key} className={`is-${item.level}`}>
      <span className="chart-reading-dot" aria-hidden="true" /><strong>{item.label}</strong> <span>{item.text}</span>
      {item.level !== 'ok' && <span className="sr-only"> ({item.level === 'alert' ? 'needs attention now' : 'outside normal'})</span>}
    </li>)}</ul>
    <details className="chart-legend"><summary>How to read this chart</summary>{legend}</details>
    <p className="chart-reading-note">Worked out from the recorded values by fixed rules. It supports, and does not replace, clinical judgement.</p>
  </div>
}

