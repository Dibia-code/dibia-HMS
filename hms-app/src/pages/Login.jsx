import { getDB } from '@/data/db'
import { desks } from '@/auth/deskPin'
import { locked } from '@/auth/handover'
import { useEffect, useState } from 'react'
import { useLocation, useNavigate, Link } from 'react-router-dom'
import { useAuth } from '@/auth/AuthContext'
import { permissionsFor, landingPath } from '@/auth/permissions'
import { Button, Field, Input, Modal, useToast } from '@/components'
import { Icon } from '@/components/Icon'
import LegalFooter from '@/components/LegalFooter'
import { apiBase } from '@/lib/apiBase'
import { hmsBackendAuthEnabled, hmsDemoModeEnabled } from '@/lib/runtimeMode'
import DemoGuide from '@/features/demo/DemoGuide'
import { DEMO_ROLES, lastDemoRole, rememberDemoRole } from '@/features/demo/demoData'
const backendAuthEnabled = hmsBackendAuthEnabled

export default function Login() {
  const { login, offlineLogin, loginDemoAccount, isAuthed, user, landingPath: currentLanding } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const toast = useToast()

  const deskEnabled = import.meta.env.VITE_DESK_PIN === 'true' && backendAuthEnabled() && !!navigator.locks
  const [accounts,setAccounts] = useState([])
  const [selected,select] = useState('')
  const [pin,setPin] = useState('')
  const [repeat,setRepeat] = useState('')
  const [offline,setOffline] = useState(!navigator.onLine)
  useEffect(() => {
    if (!deskEnabled) return
    getDB().then(desks).then(setAccounts).catch(()=>setAccounts([]))
    const update = () => { setOffline(!navigator.onLine); setPin(''); setRepeat('') }
    window.addEventListener('online',update)
    window.addEventListener('offline',update)
    return () => { window.removeEventListener('online',update); window.removeEventListener('offline',update) }
  }, [deskEnabled])
  const quick = deskEnabled && offline && locked() && accounts.length > 0
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [forgot, setForgot] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetNotice, setResetNotice] = useState('')
  const [resetBusy, setResetBusy] = useState(false)
  const [demoRoleId, setDemoRoleId] = useState(lastDemoRole)
  const hospital = (() => {
    try { return JSON.parse(localStorage.getItem('dibia.hospital') || localStorage.getItem('dibia.facility') || 'null') } catch { return null }
  })()
  const demoMode = hmsDemoModeEnabled()

  // Already signed in? Skip the form.
  useEffect(() => {
    if (!demoMode && isAuthed && user?.hospitalSlug) {
      if (user.mustChangePassword && !user.passwordChangeSkipped) {
        navigate('/change-password', { replace: true })
        return
      }
      navigate(`/${user.hospitalSlug}/${currentLanding()}`, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthed, demoMode])

  async function submit(nextEmail) {
    const em = (nextEmail ?? email).trim().toLowerCase()
    if (!em) {
      setError('Enter your phone number or email')
      return
    }
    setBusy(true)
    setError('')
    try {
      if (pin !== repeat || (pin && !/^\d{6}$/.test(pin))) throw Error('Enter the same six digits twice.')
      const session = await login(em, password, pin, accounts.find(a=>a.key===selected)?.deviceId)
      if (session.mustChangePassword) {
        navigate('/change-password', { replace: true })
        return
      }
      const perms = permissionsFor(session.roles)
      const landing = landingPath(perms)
      const from = location.state?.from?.pathname
      const dest =
        from && from.startsWith(`/${session.hospitalSlug}`)
          ? from
          : `/${session.hospitalSlug}/${landing}`
      toast.success(`Welcome back, ${session.name.split(' ')[0]}`)
      navigate(dest, { replace: true })
    } catch (err) {
      if (err.code === 'REGISTRATION_PENDING') {
        navigate('/approval-pending', { replace: true, state: { email: em } })
        return
      }
      setError(err.message || 'Could not sign in')
    } finally {
      setBusy(false)
    }
  }

  async function submitDemo(staffId, route) {
    setBusy(true)
    setError('')
    try {
      const session = await loginDemoAccount(staffId)
      rememberDemoRole(staffId)
      // "Dr. Okafor", not "Dr.": keep the surname when the name starts with a title.
      const [first, second] = session.name.split(' ')
      toast.success(`Welcome to the demo, ${/^(dr|mr|mrs|ms|prof|nurse|pharm)\.?$/i.test(first) && second ? `${first} ${second}` : first}`)
      const destination = route || landingPath(permissionsFor(session.roles))
      navigate(`/${session.hospitalSlug}/${destination}`, { replace: true })
    } catch (err) {
      setError(err.message || 'Could not open the demo account')
    } finally {
      setBusy(false)
    }
  }

  async function copyDemoEmail() {
    const account = DEMO_ROLES.find((role) => role.id === demoRoleId)
    if (!account) return
    try {
      await navigator.clipboard.writeText(account.email)
      toast.success('Demo email copied')
    } catch {
      setEmail(account.email)
      toast.info('Demo email added to the sign-in field')
    }
  }

  async function sendPasswordReset() {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resetEmail.trim())) {
      setResetError('Enter the email address on your staff account.')
      return
    }
    setResetBusy(true)
    setResetError('')
    setResetNotice('')
    try {
      const response = await fetch(`${apiBase()}/auth/forgot-password`, {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: resetEmail.trim().toLowerCase() }),
      })
      const result = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(result.message || 'Password reset is temporarily unavailable.')
      setResetNotice(result.message || 'If an account exists for that email, a password reset link will be sent.')
    } catch (err) {
      setResetError(err.message || 'Password reset is temporarily unavailable.')
    } finally {
      setResetBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <div className="auth-card">
        <div className="brand">
          <span className="mark">
            <Icon name="activity" size={20} />
          </span>
          <span className="name">Dibia</span>
        </div>
        {location.search.includes('handover=1') && <p role="status">Staff handover. Sign in with your own account.</p>}
      <h1>{demoMode ? 'Explore Dibia HMS' : 'Sign in'}</h1>
        {demoMode && <a href="/demo/care">Open My Care · personal demo</a>}
        <div className="sub">{demoMode ? 'Choose a sample role and explore the hospital workflows.' : hospital?.name ? hospital.name : 'Hospital management that keeps working offline.'}</div>

        <>
            {demoMode && <section className="demo-entry" aria-label="Demo sign in">
              <div>
                <div className="section-label">Preview the hospital</div>
                <p>Choose a role to open the matching workspace. Demo records stay in this browser and do not sync to a real hospital.</p>
              </div>
              <Field label="Demo role" htmlFor="demo-role">
                <select style={{appearance:"auto",backgroundImage:"none"}} id="demo-role" value={demoRoleId} onChange={(event) => setDemoRoleId(event.target.value)}>
                  {DEMO_ROLES.map((role) => <option key={role.id} value={role.id}>{role.label}</option>)}
                </select>
              </Field>
              <div className="demo-login-account">
                <span><span className="demo-login-label">Email</span><code>{DEMO_ROLES.find((role) => role.id === demoRoleId)?.email}</code></span>
                <Button variant="quiet" size="sm" onClick={copyDemoEmail}>Copy</Button>
              </div>
              <p className="demo-password-note">No password is needed for this browser-only guest preview.</p>
              <p className="demo-role-description">{DEMO_ROLES.find((role) => role.id === demoRoleId)?.note}</p>
              <div className="demo-login-actions">{window.location.hostname.endsWith(".pages.dev")&&<a href="/signs">Station signs and cards</a>}
                <Button variant="primary" disabled={busy} onClick={() => submitDemo(demoRoleId, DEMO_ROLES.find((role) => role.id === demoRoleId)?.route)}>{busy ? 'Opening demo...' : 'Use this demo role'}</Button>
                <DemoGuide autoOpen={new URLSearchParams(location.search).get('guide') === '1'} />
                {import.meta.env.VITE_HMS_DEMO_MODE === "true" && <Link to="/demo/rounds">Try delegated rounds</Link>}
              </div>
            </section>}
            {deskEnabled && accounts.length>0 && <Field label="Returning staff" htmlFor="desk-account">
              <select id="desk-account" value={selected} onChange={e=>{select(e.target.value);setPin('');setRepeat('')}}>
                <option value="">{quick?'Choose your name':'Use current device pairing'}</option>
                {accounts.map(a=><option key={a.key} value={a.key}>{a.name}</option>)}
              </select>
            </Field>}
            {quick && <form onSubmit={async e=>{
              e.preventDefault()
              setBusy(true)
              try { await offlineLogin(selected,pin) }
              catch(err) { setError(err.message); setPin('') }
              finally { setBusy(false) }
            }}>
              <Field error={error} label="Your six-digit offline PIN" htmlFor="offline-pin">
                <Input id="offline-pin" type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={e=>setPin(e.target.value)}/>
              </Field>
              <Button type="submit" disabled={busy || !selected || pin.length!==6}>Continue offline</Button>
              <p>Sign in again when the connection returns. Five failed attempts require online sign-in.</p>
            </form>}
            {!demoMode && !quick && <form onSubmit={(e) => { e.preventDefault(); submit() }}>
              <Field label="Phone number or email" htmlFor="email" error={error}>
                <Input id="email" type="text" inputMode="email" autoComplete="username" placeholder="0803 000 0000 or you@hospital.ng" value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
              </Field>
              <Field label={backendAuthEnabled() ? 'Access code or password' : 'Password or PIN'} htmlFor="password" hint={backendAuthEnabled() ? 'New staff use the temporary access code from their admin. Change it with Forgot password.' : 'Use any password or PIN in this preview.'}>
                <div className="password-input-wrap">
                  <Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" placeholder={backendAuthEnabled() ? 'Access code or password' : 'Password or PIN'} value={password} onChange={(e) => setPassword(e.target.value)} />
                  <button type="button" className="password-toggle" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword((visible) => !visible)}>{showPassword ? 'Hide' : 'Show'}</button>
                </div>
              </Field>
              <div style={{ textAlign: 'right', marginTop: -6, marginBottom: 12 }}>
                <Button type="button" variant="quiet" size="sm" onClick={() => { setResetEmail(email.includes('@') ? email.trim() : ''); setResetError(''); setResetNotice(''); setForgot(true) }}>Forgot your password or PIN?</Button>
              </div>
              {deskEnabled && !offline && <details>
                <summary>Set a Reception PIN for this shift</summary>
                <p>On your approved device, enter six digits twice for up to eight hours of offline handovers. Leaving both blank clears your previous PIN on sign-in.</p>
                <label>New PIN <Input type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={pin} onChange={e=>setPin(e.target.value)}/></label>
                <label>Repeat PIN <Input type="password" autoComplete="new-password" inputMode="numeric" maxLength={6} value={repeat} onChange={e=>setRepeat(e.target.value)}/></label>
              </details>}
              <Button variant="primary" size="lg" type="submit"  block disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</Button>
            </form>}

            {!demoMode && hospital && <div className="addr"><b>{hospital.name}</b>{hospital.address ? <><br />{hospital.address}</> : null}</div>}
            {forgot && (
              <Modal title="Reset your password" onClose={() => setForgot(false)} labelledBy="forgot-title" actions={<><Button variant="quiet" onClick={() => setForgot(false)}>Close</Button><Button variant="primary" disabled={resetBusy || !resetEmail.trim()} onClick={sendPasswordReset}>{resetBusy ? 'Sending...' : 'Send reset link'}</Button></>}>
                <p>Enter the email address on your staff account. We will email a secure link to reset its password. The same reset works for hospital admins and staff.</p>
                <Field label="Account email" htmlFor="reset-email"><Input id="reset-email" type="email" autoComplete="email" value={resetEmail} onChange={(event) => setResetEmail(event.target.value)} placeholder="you@hospital.ng" /></Field>
                {resetError && <div role="alert" style={{ color: 'var(--critical)', fontSize: 13 }}>{resetError}</div>}
                {resetNotice && <div role="status" className="text-muted">{resetNotice}</div>}
              </Modal>
            )}
            {!demoMode && <div className="foot">New hospital? <Link to="/register">Create an account</Link></div>}
            {!demoMode && <div className="demo-entry">
              <div>
                <div className="section-label">Want to look around first?</div>
                <p>Explore the sample hospital as a guest. Demo data stays in this browser.</p>
              </div>
              <a className="btn btn-amber" href="https://dibia-hms-demo.vercel.app/demo">Preview demo</a>
            </div>}
            {demoMode && <p className="foot"><a href="/login">Return to hospital sign in</a></p>}
        </>
        <LegalFooter />
      </div>
    </div>
  )
}

