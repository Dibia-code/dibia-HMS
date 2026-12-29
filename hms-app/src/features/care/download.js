// Export only the patient-visible summary. Never serialize the member object or staff data.
export function patientCopy(member) {
  return {
    scope: 'Dibia training · Available visit and payment summary only. Clinical notes and attachments are not included.',
    downloadedAt: new Date().toISOString(),
    name: member.name, facility: member.facility,
    visits: (member.visits || []).map(({date, status}) => ({date, status})),
    ... (member.balance == null ? {} : {balanceNGN:member.balance}),
    ... (member.receipts ? {receipts:member.receipts.map(({number,amount}) => ({number,amountNGN:amount}))} : {})
  }
}

export function downloadCopy(member) {
  if (!window.confirm('This copy will stay on this device after you sign out. Save it only on a device you trust. Continue?')) return
  const file = new Blob([JSON.stringify(patientCopy(member), null, 2)], {type:'application/json'})
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'Dibia-summary.json'
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
