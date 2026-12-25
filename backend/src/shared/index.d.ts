export interface Session { roles: string[], grants?: string[], denies?: string[] }
export interface Revision { id: string, revision?: number }
export interface PendingChange { entity: string, recordId: string, opId: string, op: 'create'|'update'|'delete', payload: Record<string,unknown> }
export function orderedBatch<T extends PendingChange>(entries:T[],limit:number):T[]
export function patientConflict(original:Revision,next:Revision):boolean
export function hasPermission(check:Session & {permission:string}):boolean
export function requireVitals(input:Record<string,unknown>,age:number|null):unknown
export function enforceAllergies(patient:Record<string,unknown>,lines:Record<string,unknown>[]):unknown
export function pressureCategory(input:{systolic:number,diastolic:number,pregnant:boolean,age:number}):unknown
export function phoneTasks(session:Session):string[]
export function notification(event:{kind:string}):{title:string,body:string}
export function staffAlert(kind:string):{grade:'Urgent'|'Action'|'Info',body:string,buttons:string[],sound:boolean,persistent:boolean}

export function nextStep(visit?:{status:string},balance?:number|null):[string,string]
export const dailyGoals:string[]
export function consoleLogin(origin?:string):string|null
