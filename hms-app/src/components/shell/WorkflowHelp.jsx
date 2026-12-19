import { useState } from 'react'
import { useAuth } from '@/auth/AuthContext'
import { useSyncEngine } from '@/data/RepositoryContext'
import { requestGuide } from '@/lib/assistant'
import { Modal } from '../ui/Modal'
import { Button } from '../ui/Button'

const topics = [
  ['sync','My changes are waiting to send','dashboard.view'],
  ['queue','Find a queued visit','queue.view'],
  ['transfer','A transfer is still pending','billing.view'],
  ['indicator','Explain a sample amber sync indicator','dashboard.view'],
]

export function WorkflowHelp({ onClose }) {
  const { can } = useAuth()
  const { remote } = useSyncEngine()
  const [language,setLanguage]=useState('en')
  const [busy,setBusy]=useState(false)
  const [answer,setAnswer]=useState('')
  async function ask(topic) {
    setBusy(true)
    setAnswer(await requestGuide(remote,topic,language))
    setBusy(false)
  }
  return <Modal title="Dibia assistant" onClose={onClose}
    actions={<Button onClick={onClose}>Close</Button>}>
    <p>Workflow help only. No patient records are shared.</p>
    <label>Reply language <select value={language} disabled={busy} onChange={e=>{setLanguage(e.target.value);setAnswer('')}}>
      <option value="en">English</option><option value="pcm">Nigerian Pidgin</option>
    </select></label>
    {topics.filter(([, ,permission])=>can(permission)).map(([topic,label])=>
      <Button key={topic} variant="ghost" block disabled={busy} onClick={()=>ask(topic)}>{label}</Button>)}
    <p role="status">{busy?'Checking…':answer}</p>
    {answer && !busy && <Button variant="quiet" onClick={()=>ask('follow')}>What else should I check?</Button>}
  </Modal>
}
