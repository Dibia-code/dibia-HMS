export const levels=['student','house_officer','registrar','consultant']
export const decisions=['sign','prescribe','order','discharge']
export function validPolicy(policy){
 return !!policy?.levels && typeof policy.levels==='object'&&!Array.isArray(policy.levels) &&
   Object.entries(policy.levels).every(([id,l])=>/^[a-zA-Z0-9_-]{1,120}$/.test(id)&&levels.includes(l)) &&
   Array.isArray(policy.senior)&&policy.senior.every(action=>decisions.includes(action))
}
export function permits(policy,id,action){
 if(action==='draft')return true
 const level=policy?.levels?.[id]
 return decisions.includes(action)&&levels.includes(level)&&level!=='student'&&
   (!policy.senior.includes(action)||['registrar','consultant'].includes(level))
}
