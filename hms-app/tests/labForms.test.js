import assert from 'node:assert/strict'
import test from 'node:test'
import { diagnosticServices, advanceDiagnostic } from '../src/lib/diagnostics.js'
import { flagValue, referenceText, reportComplete, missingRequestDetails, resultLayout, serviceForm, ageFrom } from '../src/lib/labForms.js'

const svc = (id) => diagnosticServices.find((s) => s.id === id)

test('every catalogue test has a department form and a result layout', () => {
  for (const s of diagnosticServices) {
    assert.ok(serviceForm(s), s.id)
    const layout = resultLayout(s)
    assert.ok(layout.type === 'table' ? layout.rows.length : layout.fields.length, s.id)
  }
})

test('flags numbers against sex-specific ranges', () => {
  const hb = svc('fbc').fields.find((f) => f.name === 'Haemoglobin')
  assert.equal(flagValue(hb, '12.5', 'male'), 'L')
  assert.equal(flagValue(hb, '12.5', 'female'), '')
  assert.equal(flagValue(hb, '18', 'female'), 'H')
  assert.equal(referenceText(hb, 'female'), '12 – 15.5')
  assert.equal(flagValue(hb, '', 'male'), '')
  const mp = svc('mp').fields[0]
  assert.equal(flagValue(mp, 'Seen'), 'Abnormal')
  assert.equal(flagValue(mp, 'Not seen'), '')
})

test('department request forms enforce their required questions', () => {
  assert.deepEqual(missingRequestDetails(svc('culture'), { specimen: 'Urine (midstream)' }), ['Antibiotics in the last 2 weeks'])
  assert.deepEqual(missingRequestDetails(svc('uec'), { specimen: 'Serum', fasting: 'Random / not fasting' }), [])
  assert.ok(missingRequestDetails(svc('cxr'), {}).includes('Pregnancy status (women 12–50)'))
})

test('a culture with growth needs an organism and sensitivities before review', () => {
  const s = svc('culture')
  assert.equal(reportComplete(s, { culture: 'No growth after 48 hours' }), true)
  assert.equal(reportComplete(s, { culture: 'Growth of', organism: 'E. coli' }), false)
  assert.equal(reportComplete(s, { culture: 'Growth of', organism: 'E. coli', sensitivity: { Ceftriaxone: 'S' } }), true)
})

test('tabulated tests need every row before review', () => {
  const order = { service: svc('uec'), status: 'completed', revision: 1, releases: [], history: [] }
  const partial = { values: { Sodium: { value: '140' } } }
  assert.throws(() => advanceDiagnostic(order, 'review', { report: partial }, { userId: 'a', name: 'A' }, 'now'), /Complete all result fields/)
  const full = { values: Object.fromEntries(svc('uec').fields.map((f) => [f.name, { value: '1' }])) }
  assert.equal(advanceDiagnostic(order, 'review', { report: full }, { userId: 'a', name: 'A' }, 'now').status, 'review')
})

test('admin-added services fall back to a form from their area', () => {
  assert.equal(serviceForm({ area: 'Haematology', kind: 'specimen' }), 'haematology')
  assert.equal(serviceForm({ area: 'Imaging', kind: 'study' }), 'radiology')
  assert.equal(ageFrom('2000-06-15', new Date('2026-06-14')), 25)
})

test('haemoglobin below seven is critical, not just low',()=>{
 const hb=svc('fbc').fields.find(r=>r.name==='Haemoglobin')
 assert.equal(flagValue(hb,'3.0'),'CRITICAL')
 assert.equal(flagValue(hb,'7.0'),'L')
})

import {criticalStatus} from '../src/lib/labForms.js'
test('critical alerts survive release and require acknowledgement of the current version',()=>{
 const release={releasedAt:new Date(0).toISOString(),report:{values:{Haemoglobin:{value:'3.0'}}}}
 const o={service:svc('fbc'),releases:[release,release],notifications:[{version:1,acknowledgement:'received'}]}
 assert.equal(criticalStatus(o,1799999).overdue,false)
 assert.equal(criticalStatus(o,1800000).overdue,true)
 o.notifications.push({version:2,acknowledgement:'received'})
 assert.equal(criticalStatus(o,1800000).overdue,false)
 assert.equal(flagValue({name:'Test',criticalHigh:10},11),'CRITICAL')
})

test('blood count needs white cells and platelets plus either Hb or PCV',()=>{
 const service=svc('fbc')
 const values={'White cell count':{value:'5'},Platelets:{value:'230'}}
 assert.equal(reportComplete(service,{values}),false)
 for(const name of ['Haemoglobin','PCV'])assert.equal(reportComplete(service,{values:{...values,[name]:{value:'12'}}}),true)
 assert.equal(referenceText(service.fields.find(r=>r.name==='Blasts')),'0')
})
import {differentialWarning} from '../src/lib/labForms.js'
test('differential allows rounding and counts manual cells',()=>{
 assert.ok(differentialWarning({Neutrophils:{value:'60'}}))
 assert.equal(differentialWarning({Neutrophils:{value:'60'},Lymphocytes:{value:'37'},Bands:{value:'2'}}),'')
 for(const service of diagnosticServices) {
   const layout=resultLayout(service)
   if(layout.type==='table')for(const row of layout.rows)assert.notEqual(referenceText(row),'< 0')
 }
})

test('outside slips need no guessed physiotherapy details or mobility', () => {
  assert.deepEqual(missingRequestDetails(svc('physio'), {}), [])
  assert.deepEqual(missingRequestDetails(svc('cxr'), {region:'Chest PA', pregnancy:'Not applicable'}), [])
  assert.ok(missingRequestDetails(svc('cxr'), {}).length >= 2)
})
test('X-ray reference survives retries and preserves an outside number only for outside requests', async () => {
  const {studyNumber} = await import('../src/lib/labForms.js')
  const ref = source => studyNumber(svc('cxr'), '12345678-abcd-1111:cxr', ' EXT-07 ', source)
  assert.equal(ref('walk-in'), 'EXT-07')
  assert.equal(ref('clinical'), 'XR-12345678ABCD-CXR')
  assert.equal(studyNumber(svc('cxr'), '12345678-abcd-1111:cxr', '', 'external'), ref('clinical'))
  assert.equal(studyNumber(svc('physio'), 'test', '', 'external'), '')
})
test('result entry starts only after technical completion for studies and specimens', async () => {
  const { diagnosticActions } = await import('../src/lib/diagnostics.js')
  for (const id of ['cxr', 'fbc']) {
    const actions = status => diagnosticActions({status, service: svc(id), releases: [], history: []})
    assert.equal(actions('ordered').draft, undefined)
    assert.equal(actions(id === 'cxr' ? 'arrived' : 'received').draft, undefined)
    assert.ok(actions('completed').draft)
    assert.ok(actions('draft').draft)
    assert.equal(actions('released').draft, undefined)
  }
})

test('routine FBC has counts and indices without ESR or parasite prompts', () => {
  const panel = resultLayout(svc('fbc'))
  for (const key of ['Red blood cells','White cell count','Basophils','MCH','MCHC','MCV','RDW-CV','RDW-SD','MPV','PDW','Plateletcrit']) {
    assert.equal(panel.rows.filter(row=>row.name===key).length,1,key)
  }
  assert.doesNotMatch(JSON.stringify(panel),/parasite|ESR/i)
  assert.ok(svc('esr') && svc('mp'))
  const prior = {...svc('fbc'), fields:[...panel.rows,{name:'ESR'}]}
  assert.ok(resultLayout(prior).rows.some(r=>r.name==='ESR'))
})
