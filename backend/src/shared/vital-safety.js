// Provisional limits pending clinical sign-off. Child readings require manual
// paediatric review rather than an adult score or assumed normal range.
export const vitalSettings = {
  adult: {temperature:[25,45,34,41], pulse:[0,350,40,180], respiratoryRate:[0,120,8,40],
    oxygen:[0,100,85,100], systolic:[1,300,80,220], diastolic:[1,299,1,299]},
  minimumAdultAge:16,
}
export function ageYears(patient={}) {
  if (!patient.dob) return patient.ageAtRegistration === '' || patient.ageAtRegistration == null ? null : Number(patient.ageAtRegistration)
  const birth = new Date(patient.dob)
  if (!Number.isFinite(+birth) || birth>Date.now()) return null
  const now = new Date()
  let age = now.getUTCFullYear()-birth.getUTCFullYear()
  if (now.toISOString().slice(5,10)<birth.toISOString().slice(5,10)) age--
  return age
}

export function assessVitals(input,age,settings=vitalSettings) {
  const values={...input}
  const flags=[]
  if (values.bloodPressure) {
    const match=/^(\d{1,3})\s*\/\s*(\d{1,3})$/.exec(values.bloodPressure.trim())
    if (!match) throw Error('Check blood pressure format.')
    values.systolic=match[1]
    values.diastolic=match[2]
  }
  const child = age != null && age < settings.minimumAdultAge
  for (const [key,[min,max,low,high]] of Object.entries(settings.adult)) {
    const raw=values[key]
    if (raw==null || raw==='') continue
    const n=Number(raw)
    if (!/^\d+(\.\d+)?$/.test(String(raw).trim()) || n<min || n>max) throw Error('Check the '+key+' value.')
    if (n<low || n>high) flags.push(key)
  }
  if (values.diastolic && Number(values.diastolic)>=Number(values.systolic)) throw Error('Diastolic pressure must be lower than systolic.')
  if (child && Object.keys(settings.adult).some(k=>values[k]!=null && values[k]!=='')) flags.push('paediatric review')
  return flags
}
export function requireVitals(values,age) {
  const flags=assessVitals(values,age)
  if(flags.length && (values.confirmed!==true || !values.reason?.trim())) throw Error('Confirm unusual readings and document the reason.')
  return flags
}

// ISH 2020 categories use the higher of the two readings.
export function pressureCategory({systolic:s,diastolic:d,pregnant,age}) {
  if (s==null || d==null || !Number.isFinite(+s) || !Number.isFinite(+d) || +d>=+s) return 'Check reading'
  if (pregnant && (s>=160 || d>=110)) return 'Urgent pregnancy review'
  if (pregnant) return s>=140 || d>=90 ? 'Raised in pregnancy' : 'Review in pregnancy'
  if (age!=null && age<18) return 'Paediatric review'
  if (s>=160 || d>=100) return 'Grade 2'
  if (s>=140 || d>=90) return 'Grade 1'
  if (s>=130 || d>=85) return 'High-normal'
  return s<90 ? 'Low systolic pressure' : 'Normal'
}
