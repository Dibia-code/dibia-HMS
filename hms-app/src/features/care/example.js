import { sampleMember } from '../../../../backend/src/shared/careTraining'
const date = (offset = 0) => new Date(Date.now() + 86400000 * offset)
export const example = {
  ...sampleMember,
  example: true,
  facility: 'Oji Medical Centre',
  local: 'OMC-026-0187',
  balance: 5600,
  visits: [
    { date: date(), status: 'at_cashier',
      title: 'Outpatient visit',
      results: [{ name: 'Malaria rapid test', value: 'Positive' }],
      medicines: ['Artemether–lumefantrine', 'Paracetamol 500 mg'] },
    { date: date(-30), status: 'closed',
      title: 'Blood pressure review',
      results: [{ name: 'Fasting blood sugar', value: '5.1 mmol/L' }],
      medicines: ['Amlodipine 5 mg'] },
  ],
  receipts: [{ number: 'RCP-DEMO01', amount: 3500 }],
}
export const format = (offset, options) =>
  date(offset).toLocaleDateString('en-GB', { ...options, timeZone: 'Africa/Lagos' })
export const exampleReturnDate = () => format(2, { weekday: 'short', day: 'numeric', month: 'short' })
