import {createContext,useContext,useState,useRef} from 'react'
import {useAuth} from '@/auth/AuthContext'
import {useRepo} from '@/data/RepositoryContext'

const Context = createContext(null)
function Session({children}) {
  const store = useRef(new Map())
  return <Context.Provider value={store.current}>{children}</Context.Provider>
}

export function IntakeDrafts({children}) {
  const {user} = useAuth()
  const repo = useRepo()
  const scope = JSON.stringify([user?.userId,user?.hospitalId,user?.roles,repo.branchId])
  return <Session key={scope}>{children}</Session>
}

// Leave identifiable drafts in memory only. Never fill a new patient from an old draft.
export function useIntakeDraft(key, blank) {
  const store = useContext(Context)
  const [form, update] = useState(blank)
  const current = useRef(blank)
  const [pending, offer] = useState(()=>store?.get(key))
  function setForm(change) {
    const value = typeof change === 'function' ? change(current.current) : change
    if (value === blank) store?.delete(key)
    else store?.set(key,value)
    current.current = value
    update(value)
    offer(null)
  }
  function discard() { current.current = blank; store?.delete(key); offer(null); update(blank) }
  const prompt = pending && <div className="draft-offer" role="status">
    <span>Unfinished details · {pending.firstName} {pending.surname}</span>
    <button type="button" onClick={()=>setForm(pending)}>Resume</button>
    <button type="button" onClick={discard}>Discard</button>
  </div>
  return [form,setForm,prompt,discard]
}
