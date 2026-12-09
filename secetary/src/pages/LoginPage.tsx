import { Spinner } from '../components/ui/spinner'
import { useState } from 'react'
import { Icon } from '../components/Icons'
import { client, message } from '../lib/school-api'

const demoAutoLogin = import.meta.env.VITE_DEMO_AUTO_LOGIN === 'true'
const demoEmail = import.meta.env.VITE_DEMO_SECRETARY_EMAIL?.trim() || ''
const demoPassword = import.meta.env.VITE_DEMO_SECRETARY_PASSWORD || ''

export function LoginPage({ error = '', recovery = false, recovered }: { error?: string; recovery?: boolean; recovered?: () => void }) {
  const [email, setEmail] = useState(''), [password, setPassword] = useState(''), [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState<'signin' | 'recover' | null>(null), [notice, setNotice] = useState('')
  const isDemo = demoAutoLogin && !recovery

  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy('signin'); setNotice('')
    try {
      if (isDemo) {
        if (!demoEmail || !demoPassword) {
          setNotice('Set VITE_DEMO_SECRETARY_EMAIL and VITE_DEMO_SECRETARY_PASSWORD in your env file.')
          return
        }
        const result = await client().auth.signInWithPassword({ email: demoEmail, password: demoPassword })
        if (result.error) throw result.error
        return
      }
      const result = recovery ? await client().auth.updateUser({ password }) : await client().auth.signInWithPassword({ email: email.trim(), password })
      if (result.error) throw result.error
      setPassword(''); if (recovery) recovered?.()
    } catch (error) { setNotice(message(error)) } finally { setBusy(null) }
  }
  async function forgot() {
    if (!email.trim()) { setNotice('Enter your secretary email first.'); return }
    setBusy('recover'); setNotice('')
    try { const result = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password` }); if (result.error) throw result.error; setNotice('If this email has an account, a recovery link will be sent.') } catch (error) { setNotice(message(error)) } finally { setBusy(null) }
  }
  return <main className="auth-page"><section className="auth-brand"><div className="brand-glow one"/><div className="brand-glow two"/><div className="auth-lockup"><span>W</span><div><strong>Wesley</strong><small>Nursery & Primary School</small></div></div><div className="auth-copy"><span>School office</span><h1>Keep every<br />record <em>clear.</em></h1><p>A focused workspace for admissions, student records and daily school operations.</p></div></section>
    <section className="auth-form-side"><div className="auth-card"><span className="auth-icon"><Icon name="user" size={24}/></span><span className="page-eyebrow">Secretary portal</span><h2>{recovery ? 'Choose a new password' : 'Welcome back'}</h2><p>{recovery ? 'Use at least 12 characters for your new password.' : isDemo ? 'Click below to enter the secretary workspace.' : 'Sign in to your secretary workspace.'}</p><form onSubmit={submit} aria-busy={!!busy}>
      {!recovery && !isDemo && <label>Email address<input type="email" required autoComplete="username" placeholder="secretary@school.org" value={email} onChange={event => setEmail(event.target.value)} /></label>}
      {!isDemo && <label>{recovery ? 'New password' : 'Password'}<span className="password-field"><input type={visible ? 'text' : 'password'} required minLength={recovery ? 12 : undefined} autoComplete={recovery ? 'new-password' : 'current-password'} value={password} onChange={event => setPassword(event.target.value)} /><button type="button" onClick={() => setVisible(value => !value)}>{visible ? 'Hide' : 'Show'}</button></span></label>}
      {(notice || error) && <p className="auth-error" role="status">{notice || error}</p>}<button className="primary-button sign-in" disabled={!!busy}>{busy === 'signin' ? <><Spinner aria-hidden="true" /> {recovery ? 'Saving password…' : 'Signing in…'}</> : recovery ? 'Save new password' : 'Sign in'}</button>
      {!recovery && !isDemo && <button className="forgot-button" type="button" disabled={!!busy} onClick={() => void forgot()}>{busy === 'recover' ? <><Spinner aria-hidden="true" /> Sending recovery link…</> : 'Forgot password?'}</button>}
    </form></div></section>
  </main>
}
