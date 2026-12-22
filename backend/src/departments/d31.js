import { action as a, doctor, nurse, requireThat as check } from './core.js'
const staff = [doctor, nurse]
const chart = (name, fields, guard) =>
  a(
    'Record ' + name,
    name,
    name,
    staff,
    { observedAt: 'time', ...fields, notes: 'note' },
    guard,
  )
export default {
  name: 'ICU and maternity charts',
  read: staff,
  help: 'One patient and chart per reference and shift. Use net measured inputs and outputs. Unmeasured intervals are logged separately. No automatic risk score.',
  steps: [
    a(
      'Begin chart',
      'new',
      'active',
      staff,
      {
        patient: 'id',
        shift: 'text',
        date: 'date',
        chart: ['ICU', 'Fluid', 'Newborn', 'Antenatal'],
      },
      (_, f) => ({ next: f.chart }),
    ),
    chart(
      'ICU',
      {
        respiratorySupport: 'text',
        saturationPercent: 'number',
        pulse: 'number',
        consciousness: 'text',
      },
      (_, f) =>
        check(
          +f.saturationPercent <= 100 && +f.pulse <= 300,
          'Check saturation and pulse',
        ),
    ),
    chart('Fluid', { intakeMl: 'number', outputMl: 'number' }, (d, f) => ({
      netMl:
        Math.round(
          ((d.netMl || 0) + Number(f.intakeMl) - Number(f.outputMl)) * 100,
        ) / 100,
    })),
    chart(
      'Newborn',
      { weightGrams: 'number', feeding: 'text', temperatureC: 'number' },
      (_, f) =>
        check(
          +f.weightGrams > 0 && +f.temperatureC > 20 && +f.temperatureC < 50,
          'Check weight and temperature',
        ),
    ),
    chart(
      'Antenatal',
      {
        gestationWeeks: 'number',
        systolic: 'number',
        diastolic: 'number',
        fetalAssessment: 'note',
      },
      (_, f) =>
        check(
          +f.gestationWeeks <= 45 &&
            +f.systolic > +f.diastolic &&
            +f.diastolic > 0 &&
            +f.systolic <= 300,
          'Check gestation and pressure',
        ),
    ),
    a('Log missing interval', 'Fluid', 'Fluid', staff, {
      interval: 'text',
      reason: 'note',
    }),
    a('Close shift', 'ICU|Fluid|Newborn|Antenatal', 'closed', staff, {
      handover: 'note',
    }),
  ],
}
