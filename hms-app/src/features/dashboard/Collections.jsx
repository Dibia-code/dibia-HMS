import { useAuth } from '@/auth/AuthContext'
import { useMemo, useState } from 'react'
import { Card, CardHead, StatCard } from '@/components'
import { useLiveQuery } from '@/hooks/useLiveQuery'
import { collectionSummary, receipts, watDate } from '@/lib/collections'
import { naira } from '@/lib/format'

export default function Collections({ repo, pharmacy = false }) {
  const { user } = useAuth()
  const [filters, set] = useState({date: watDate(Date.now())})
  const {data} = useLiveQuery(async () => Promise.all(
    ['payments','sales','refunds','branches','staff'].map(key => pharmacy && key === 'payments' ? [] : repo.list(key))
  ), [repo, pharmacy])
  const rows = useMemo(() => data ? receipts(...data.slice(0,3)) : [], [data])
  if (!data) return null
  const credit = data[1].filter(s => s.payment === 'credit' && s.status === 'completed' && !s.syncConflict)
    .reduce((n,s) => n + Number(s.total || 0),0)
  const labels = {
    branch: new Map(data[3].map(b => [b.id,b.name])),
    cashier: new Map(data[4].flatMap(s => [[s.id,s.name],[s.authUserId || s.id,s.name]])),
    method: new Map([['pos','Card / POS'],['cash','Cash'],['transfer','Transfer']]),
  }
  const label = (r,key) => labels[key]?.get(r[key]) || (key === 'cashier' && r.name) || r[key] || 'Unknown'
  const {matches,received,out,net}=collectionSummary(rows,filters)
  const groups = new Map()
  for (const r of matches) {
    const key = JSON.stringify([r.department,r.cashier,r.branch])
    const item = groups.get(key) || {row:r,net:0}
    item.net += r.amount
    groups.set(key,item)
  }
  const change = key => e => set({...filters,[key]:e.target.value})
  return <Card className="mb-3">
    <CardHead title={(pharmacy ? 'Pharmacy collections' : 'Collections by department') + (user?.hospitalId === 'hosp_demo' ? ' · TEST' : '')} />
    <div style={{display:'grid',gridTemplateColumns:'repeat(auto-fit,minmax(135px,1fr))',gap:10,marginBottom:16}}>
      <label>Date · WAT<input className="input" type="date" value={filters.date} onChange={change('date')}/></label>
      {Object.entries({branch:'Branch',department:'Department',cashier:'Cashier or self-pay',method:'Method'}).map(([key,title]) =>
        <label key={key}>{title}<select aria-label={title} className="input" value={filters[key] || ''} onChange={change(key)}>
          <option value="">All</option>
          {[...new Map(rows.map(r => [r[key] || 'Unknown',label(r,key)]))].map(([id,name]) => <option key={id} value={id}>{name}</option>)}
        </select></label>)}
    </div>
    <div className="stat-row cols-3">
      <StatCard label="Received" value={naira(received)}/>
      <StatCard label="Refunds & reversals" value={naira(out)}/>
      <StatCard label="Net received" value={naira(net)} tone="ok"/>
    </div>
    <p className="text-muted">Confirmed cash, card and transfer including walk-ins, less refunds and reversals. HMO and credit excluded. {pharmacy ? '' : 'Central includes mixed hospital bills.'}</p>
    {pharmacy && <p>Credit sales · all dates {naira(credit)} · excluded from receipts</p>}
    {[...groups].map(([key,{row,net}]) => <div key={key} className="row-line">
      <span className="grow"><strong>{row.department}</strong> · {label(row,'cashier')} · {label(row,'branch')}</span>
      <strong>{naira(net)}</strong>
    </div>)}
    <details style={{marginTop:12}} open={matches.length <= 6}><summary style={{cursor:'pointer'}}>{matches.length} payment entries · View receipts</summary>
      {matches.map((r,i) => <div className="row-line" key={i}>
        <span className="grow"><strong>{r.department} · {label(r,'cashier')}</strong>
          <span className="r-sub">{label(r,'branch')} · {r.date} · {label(r,'method')}</span>
          <span className="r-sub">{r.action} {r.receipt} {r.providerReference && <>· {r.providerReference} </>} {r.original && <>against {r.original} · {r.reason}</>}</span>
        </span><strong>{naira(r.amount)}</strong>
      </div>)}
    </details>
  </Card>
}
