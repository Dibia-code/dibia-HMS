import {Field,Input,Select} from './ui/Field'
import {contacts,reasons} from '@/lib/contact'

export default function ContactFields({id,form,set,error}) {
  const owner=form.contactOwner || 'Patient'
  return <>
    <Field label="Contact for this patient" htmlFor={id+'-owner'} error={error}>
      <Select id={id+'-owner'} value={owner} onChange={set('contactOwner')}>
        {contacts.map(c=><option key={c}>{c}</option>)}
      </Select>
    </Field>
    {owner==='Unavailable' ?
      <Field label="Reason" htmlFor={id+'-reason'} required hint="Care can continue without a phone.">
        <Select id={id+'-reason'} value={form.contactReason || ''} onChange={set('contactReason')}>
          <option value="">Choose reason</option>
          {reasons.map(c=><option key={c}>{c}</option>)}
        </Select>
      </Field> : owner==='Patient' ?
      <Field label="Patient phone" htmlFor={id} required>
        <Input type="tel" id={id} value={form.phone || ''} onChange={set('phone')} placeholder="0803 000 0000"/>
      </Field> : <>
        <Field label={owner+' name'} htmlFor={id+'-name'} required>
          <Input id={id+'-name'} value={form.kinName || ''} onChange={set('kinName')}/>
        </Field>
        <Field label={owner+' phone'} htmlFor={id+'-kin'} required hint="Contact only. App access requires separate verification.">
          <Input type="tel" id={id+'-kin'} value={form.kinPhone || ''} onChange={set('kinPhone')}/>
        </Field>
      </>}
  </>
}
