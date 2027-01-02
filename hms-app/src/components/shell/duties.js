// Rank existing, permission-filtered navigation. This never grants access.
const routine = {
  facility_admin:['staff','devices','reports','audit','settings'],
  ceo_owner:['ceo','reports','branches','staff','audit','settings'],
  super_admin:['staff','devices','branches','reports','audit','settings'],
  branch_manager:['reception','queue','cashier','inventory','staff','reports'],
  receptionist: ['reception','queue'],
  doctor: ['doctor','ward-rounds','queue','theatre'],
  nurse: ['nursing','queue','ward-settings'],
  ward_assistant: ['nursing','queue'],
  laboratory_technician: ['diagnostics','laboratory','queue'],
  mortuary_attendant: ['mortuary'],
  pharmacist: ['dispensing','pos','inventory'],
  superintendent_pharmacist: ['dispensing','inventory','pos'],
  dispenser: ['dispensing','inventory'],
  cashier: ['cashier','bills','report'],
  pharmacy_cashier: ['pos','refund','report'],
  sales_staff: ['pos','customers','inventory'],
  inventory_officer: ['inventory','purchasing','stocktaking'],
  warehouse_officer: ['warehouse','inventory','stocktaking'],
  accountant: ['bills','hmo','expenses','reports']
}
export function duties(sections,roles=[]){
  const items=sections.flatMap(section=>section.items)
  const ordered=[...new Set(roles.flatMap(r=>routine[r]||[]))]
  const full=!ordered.length
  const preferred=ordered.map(to=>items.find(item=>item.to===to)).filter(Boolean)
  const primary=full?items:items.filter(i=>i.to==='dashboard'||preferred.includes(i))
  const secondary=items.filter(i=>!primary.includes(i))
  return {primary,secondary,preferred}
}
export function referralLink(user){
  return user.roles?.some(r=>['doctor','laboratory_technician','pharmacist'].includes(r)) && !['department.read','clinical.workspace','referrals.read'].some(x=>user.permDenies?.includes(x))
}
export function directReferral(user){
  return referralLink(user) && user.roles?.some(r=>r==='doctor')
}
export function stationLabel(segment,roles,fallback){
  const places={doctor:'Consultation','ward-rounds':'Ward',nursing:'Nursing',cashier:'Cashier',
    theatre:'Theatre',laboratory:'Laboratory',diagnostics:'Laboratory',reception:'Reception',
    dispensing:'Pharmacy',inventory:'Pharmacy',pos:'Pharmacy'}
  if(segment==='dashboard'){
    const first=roles.map(r=>routine[r]?.[0]).find(Boolean)
    return places[first]||'Facility'
  }
  return places[segment]||fallback
}
