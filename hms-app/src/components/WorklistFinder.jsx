import { useState } from 'react'
import { findWork } from '@/lib/worklist'
import { Icon } from './Icon'

export default function WorklistFinder({ rows, hint, open, disabled = false }) {
  const [query, set] = useState('')
  const hits = findWork(rows, query)
  if (!rows.length) return null
  return (
    <div className="work-finder">
      <label>
        <Icon name="search" />
        <input
          type="search"
          value={query}
          autoComplete="off"
          aria-label={hint}
          placeholder={hint}
          onKeyDown={(e) => {
            if (e.key === 'Escape') set('')
          }}
          onChange={(e) => set(e.target.value)}
        />
      </label>
      {query.trim().length >= 2 && (
        <div className="work-hits">
          {!hits.length && <p role="status">No matches in this list</p>}
          {hits.map((r) => (
            <button
              key={r.id}
              disabled={disabled}
              type="button"
              onClick={() => {
                set('')
                open(r)
              }}
            >
              <strong>{r.patientName || r.name}</strong>
              <span>
                {[
                  r.dibiaId || r.identifier,
                  r.visitNo,
                  r.admission?.ward,
                  r.admission?.bed,
                  r.procedure,
                  r.prescriber,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
