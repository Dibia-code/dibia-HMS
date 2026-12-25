// In-memory rehearsal only. These sample challenges are never accepted by the API.
export function trainingClaim(code, now = Date.now) {
  const expiry = now() + 600000
  let attempts = 5,
    used = false
  return (entered, dob) => {
    if (used || now() >= expiry || attempts-- <= 0 || entered !== code || dob !== '1988-04-12')
      return false
    used = true
    return true
  }
}
export const sampleMember = {
  name: 'Chinedu Okeke',
  number: 'DBA-7K2M-Q9XA',
  facility: 'Demo Hospital',
  patientId: 'pt_1',
}
