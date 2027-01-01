// Public descriptions only. Never pass consultation drafts or clinical notes to clients.
export function nextStep(visit, balance) {
  switch (visit?.status) {
    case 'at_cashier':
      return balance === 0
        ? ['Check with Reception', 'Your bill is settled. Ask the team where to go next.']
        : [
            'Visit the Cashier',
            balance == null
              ? 'Ask for your itemised bill at the payment desk.'
              : 'Your balance is ₦' +
                balance.toLocaleString('en-NG') +
                '. Please settle it at the payment desk.',
          ]
    case 'at_pharmacy':
      return ['Go to Pharmacy', 'Ask the pharmacist about your prescription.']
    case 'with_doctor':
      return ['With the doctor', 'Wait for your care team’s instructions.']
    case 'pending_discharge':
      return ['Check with your nurse', 'Wait for your discharge instructions before leaving.']
    case 'waiting':
      return ['Wait to be called', 'Speak to staff if you feel worse.']
    default:
      return visit
        ? ['Check with Reception', 'Ask your care team about the next step.']
        : ['Choose a daily goal', 'Start with something small that fits your day.']
  }
}
export const dailyGoals = [
  'Take a short walk',
  'Stretch gently',
  'Check my vaccination record',
  'Record my blood pressure',
]
export function consoleLogin(origin) {
  return /^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin || '') ||
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin || '')
    ? origin + '/login'
    : null
}
