export const reasons = ['Emergency or unconscious', 'No phone', 'Contact unavailable', 'Declined']
export const contacts = ['Patient', 'Parent', 'Guardian', 'Next of kin', 'Unavailable']
export function registrationContact(data) {
  const owner = data.contactOwner || 'Patient'
  if (!contacts.includes(owner)) throw Error('Choose who owns the number.')
  if (owner === 'Unavailable') {
    if (!reasons.includes(data.contactReason)) throw Error('Choose why a phone number is unavailable.')
    return { phone:'', contactOwner:owner, contactReason:data.contactReason }
  }
  const personal = owner === 'Patient'
  const number = (personal ? data.phone : data.kinPhone)?.trim() || ''
  const normalized = number.replace(/[\s()-]/g,'')
  if (!/^(?:0[789]\d{9}|\+?234[789]\d{9}|\+(?!234)[1-9]\d{7,14})$/.test(normalized))
    throw Error('Enter a mobile number or choose Unavailable.')
  if (personal) return { phone:number, contactOwner:owner }
  if (!data.kinName?.trim()) throw Error('Enter the contact person’s name.')
  return { phone:'', kinPhone:number, kinName:data.kinName.trim(), contactOwner:owner }
}

export function needsContact(p) {
  return !p.deleted && !p.phone && !p.kinPhone && p.contactReason !== 'Declined' &&
    (p.identityPending || p.contactOwner === 'Unavailable')
}
