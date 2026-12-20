import {hasPermission} from './policy.js'

const manager=['Approvals','Alerts']
const scopes=new Map([
  ['nurse',['Triage','Observations','Drug rounds','Notes','Handover']],
  ['doctor',['Worklist','Summary','Clerking','Prescribing','Orders','Results','Ward rounds']],
  ['laboratory_technician',['Specimen barcode']],
  ['receptionist',['Emergency arrival','Patient search']],
  ...['branch_manager','general_manager','facility_admin','ceo_owner'].map(role=>[role,manager])
])

// Navigation only. Each write is independently checked by the server.
export function phoneTasks(session) {
  const tasks=new Set()
  for(const role of session.roles) {
    const list=scopes.get(role)
    if(!list) continue
    const permission=list===manager?'dashboard.view':'patients.manage'
    if(!hasPermission({...session,roles:[role],permission})) continue
    for(const task of list) tasks.add(task)
  }
  return [...tasks]
}
