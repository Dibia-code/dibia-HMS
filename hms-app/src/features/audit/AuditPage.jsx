import { useMemo, useState } from 'react'
import { useRepo } from '@/data/RepositoryContext'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { usePageHeader, Card, DataTable, Icon, Pill, Select } from '@/components'
import { formatDateTime } from '@/lib/format'
import { auditKind, belongsToPatient } from '@/lib/audit'

const show = (v) => {
  if (v == null) return '-'
  if (Array.isArray(v)) return v.length ? v.join(', ') : 'none'
  if (typeof v === 'object') return Object.entries(v).map(([k, x]) => `${k}: ${show(x)}`).join('; ')
  return String(v)
}

export default function AuditPage() {
  const repo = useRepo()
  const { data: audit } = useLiveQuery(() => repo.list('audit_log'), [repo])
  const { data: staff } = useLiveQuery(() => repo.list('staff'), [repo])
  const { data: patients } = useLiveQuery(() => repo.list('patients'), [repo])
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [patientId, setPatientId] = useState('')
  const [open, setOpen] = useState(null)

  usePageHeader({ title: 'Audit trail', subtitle: 'Every significant action, who did it, and what changed' }, [])

  const names = useMemo(() => new Map((staff || []).map((s) => [s.id, s.name])), [staff])
  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const patient = (patients || []).find((p) => p.id === patientId)
    return (audit || [])
      .slice()
      .sort((a, b) => new Date(b.at) - new Date(a.at))
      .filter((a) => kind === 'all' || auditKind(a) === kind)
      .filter((a) => !patient || belongsToPatient(a, patient))
      .filter((a) => !q || `${a.action} ${a.ref || ''} ${a.actorName || ''} ${names.get(a.actorId) || ''}`.toLowerCase().includes(q))
      .slice(0, 300)
  }, [audit, query, names, kind, patientId, patients])

  return (
    <>
      <div className="audit-filters mb-2">
        <div className="search-box" style={{ flex: '1 1 260px', maxWidth: 520 }}>
          <Icon name="search" />
          <input aria-label="Search the audit trail" placeholder="Search by staff, action or record" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="seg" style={{ gridTemplateColumns: 'repeat(3, 1fr)', width: 260 }} role="radiogroup" aria-label="Type">
          {[['all', 'All'], ['view', 'Viewed'], ['change', 'Changed']].map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}>{l}</button>)}
        </div>
        <Select aria-label="Patient" value={patientId} onChange={(e) => setPatientId(e.target.value)} style={{ flex: '0 1 240px' }}>
          <option value="">All patients</option>
          {(patients || []).slice().sort((a, b) => a.fullName.localeCompare(b.fullName)).map((p) => <option key={p.id} value={p.id}>{p.fullName}</option>)}
        </Select>
      </div>
      <Card>
        <DataTable
          onRowClick={(a) => setOpen(open === a.id ? null : a.id)}
          columns={[
            { key: 'at', header: 'When', render: (a) => formatDateTime(a.at) },
            { key: 'who', header: 'Staff', render: (a) => a.actorName || names.get(a.actorId) || (a.actorId ? 'Unknown' : 'System') },
            { key: 'action', header: 'Action', render: (a) => <span className="row" style={{ gap: 6 }}><Pill tone={auditKind(a) === 'view' ? 'info' : 'inactive'} dot={false}>{auditKind(a) === 'view' ? 'Viewed' : 'Changed'}</Pill><span className="cell-strong">{a.action.replace(/[._]/g, ' ')}</span></span> },
            {
              key: 'ref', header: 'Record',
              render: (a) => (
                <div>
                  <div>{a.ref || ''}</div>
                  {open === a.id && (a.before || a.after || a.reason) && (
                    <div className="audit-diff">
                      {a.before && <div><span>Before</span>{show(a.before)}</div>}
                      {a.after && <div><span>After</span>{show(a.after)}</div>}
                      {a.reason && <div><span>Reason</span>{a.reason}</div>}
                    </div>
                  )}
                </div>
              ),
            },
          ]}
          rows={rows}
          empty={<div className="empty-row">No activity recorded.</div>}
        />
      </Card>
      <div className="text-muted mt-2">Records are never deleted. Corrections are logged as new entries.</div>
    </>
  )
}
