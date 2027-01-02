import { catalog } from '../../../../backend/src/departments/catalog.js'
import { admin, clinical } from '../../../../backend/src/departments/core.js'

// Mirror the read and review gates in departments/service.js for discovery only.
export function taskAccess(id,{roles=[],permDenies=[]}){
  const desk=catalog[id]
  if(!desk)return false
  const read=desk.read.some(r=>roles.includes(r)) && !permDenies.includes('department.read') &&
    !(clinical.includes(id)&&permDenies.includes('clinical.workspace'))
  return read || (roles.includes(admin)&&!permDenies.includes('settings.manage'))
}
