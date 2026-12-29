import {createContext,useContext,useState,useRef,useEffect} from 'react'
import {useAuth} from '@/auth/AuthContext'
import {useRepo} from '@/data/RepositoryContext'

import {getDB} from '@/data/db'
import {draftStore} from './draftStore'

const Context = createContext(null)
function Session({children,scope}) {
  const store = useRef(draftStore(getDB,scope))
  return <Context.Provider value={store.current}>{children}</Context.Provider>
}

export function IntakeDrafts({children}) {
  const {user} = useAuth()
  const repo = useRepo()
  const scope = JSON.stringify([user?.userId,user?.hospitalId,user?.roles,user?.permDenies,repo.branchId])
  return <Session key={scope} scope={scope}>{children}</Session>
}

// Never fill a new patient from an old draft.
export function useIntakeDraft(key, blank, onResume) {
  const store = useContext(Context)
  const [form, update] = useState(blank)
  const current = useRef(blank)
  const [pending, offer] = useState(null)
  const version = useRef(0)
  const [message, report] = useState('')
  useEffect(()=>{
    let active = true
    store?.read(key).then(saved => {
      if (active && !version.current) offer(saved)
    }).catch(()=>{ if(active) report('Could not check this device for an unfinished form.') })
    return ()=>{active=false}
  },[key,store])
  function persist(value) {
    const id = ++version.current
    report(value ? 'Saving on this device…' : '')
    store?.write(key,value).then(()=>{
      if (version.current === id) report(value ? 'Draft saved on this device for 24 hours' : '')
    }).catch(()=>{
      if (version.current === id) report(value ? 'Draft not saved. Keep this page open.' : 'Could not remove the stored draft.')
    })
  }
  function setForm(change) {
    const value = typeof change === 'function' ? change(current.current) : change
    persist(value === blank ? null : value)
    current.current = value
    update(value)
    offer(null)
  }
  function discard() { current.current = blank; persist(null); offer(null); update(blank) }
  const prompt = pending ? <div className="draft-offer" role="status">
    <span>Unfinished form on this device. Resume before typing or start fresh.</span>
    <button type="button" onClick={()=>{setForm(pending);onResume?.()}}>Resume</button>
    <button type="button" onClick={discard}>Discard</button>
  </div> : <small role="status">{message}</small>
  return [form,setForm,prompt,discard,!!pending]
}
