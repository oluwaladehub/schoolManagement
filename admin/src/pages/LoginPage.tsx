import { Spinner } from '@/components/ui/spinner'
import { useRef, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { client } from '@/lib/school-api'
import { authMessage } from '@/lib/auth-errors'

export function LoginPage({ configurationError = '', successMessage = '', unavailable = false, recovery = false, onRecovered, onCancelRecovery }: {
  configurationError?: string; successMessage?: string; unavailable?: boolean; recovery?: boolean; onRecovered?: () => Promise<void>; onCancelRecovery?: () => void
}) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [notice, setNotice] = useState<{ text: string; success?: boolean } | null>(null)
  const [busy, setBusy] = useState<'signin' | 'recover' | null>(null)
  const lock = useRef(false)
  const emailInput = useRef<HTMLInputElement>(null)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current || unavailable) return
    if (recovery && password !== confirmation) { setNotice({ text: 'The passwords do not match.' }); return }
    lock.current = true; setBusy('signin'); setNotice(null)
    try {
      if (recovery) {
        const { data, error } = await client().auth.getSession()
        if (error) throw error
        if (!data.session) { setNotice({ text: 'This recovery link has expired or is invalid. Return to sign in and request a new link.' }); return }
      }
      const result = recovery ? await client().auth.updateUser({ password }) : await client().auth.signInWithPassword({ email: email.trim(), password })
      if (result.error) throw result.error
      setPassword(''); setConfirmation('')
      if (recovery) await onRecovered?.()
    } catch (e) { setNotice({ text: authMessage(e) }) }
    finally { lock.current = false; setBusy(null) }
  }

  async function recover() {
    if (lock.current || unavailable) return
    if (!emailInput.current?.reportValidity() || !email.trim()) { emailInput.current?.focus(); return }
    lock.current = true; setBusy('recover'); setNotice(null)
    try {
      const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}${import.meta.env.BASE_URL}reset-password` })
      if (error) throw error
      setNotice({ text: 'If this email has an account, a recovery link will be sent. Check your inbox and spam folder.', success: true })
    } catch (e) { setNotice({ text: authMessage(e) }) }
    finally { lock.current = false; setBusy(null) }
  }

  return <main className="login-page">
    <section className="login-brand"><div className="login-pattern" /><div className="brand-lockup"><span className="brand-mark">W</span><div><strong>Wesley</strong><small>Nursery & Primary School</small></div></div><div className="login-message"><h1>Lead the school<br />with <em>clarity.</em></h1></div></section>
    <section className="login-form-wrap"><Card className="auth-card"><CardHeader><CardTitle>{recovery ? 'Set a new password' : 'Welcome back'}</CardTitle><CardDescription>{recovery ? 'Choose a new password to secure your account.' : 'Sign in to your administrator workspace.'}</CardDescription></CardHeader><CardContent>
      <form onSubmit={submit} className="auth-form" aria-busy={!!busy}>
        <fieldset disabled={!!busy || unavailable} className="auth-fields">
          {!recovery && <><label htmlFor="email">Email address</label><Input ref={emailInput} id="email" type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} placeholder="Enter your email" required value={email} onChange={e => { setEmail(e.target.value); setNotice(null) }} /></>}
          <label htmlFor="password">{recovery ? 'New password' : 'Password'}</label>
          <div className="password-field"><Input id="password" type={showPassword ? 'text' : 'password'} autoComplete={recovery ? 'new-password' : 'current-password'} minLength={recovery ? 12 : undefined} required value={password} aria-describedby={recovery ? 'password-hint' : undefined} onChange={e => { setPassword(e.target.value); setNotice(null) }} /><button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>{showPassword ? <EyeOff /> : <Eye />}</button></div>
          {recovery && <><p id="password-hint" className="auth-hint">Use at least 12 characters.</p><label htmlFor="confirm-password">Confirm new password</label><Input id="confirm-password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={confirmation} onChange={e => { setConfirmation(e.target.value); setNotice(null) }} /></>}
          {(notice || configurationError) && <p className={notice?.success ? 'form-success' : 'form-error'} role={notice?.success ? 'status' : 'alert'}>{notice?.text || configurationError}</p>}
          {!notice && !configurationError && successMessage && <p className="form-success" role="status">{successMessage}</p>}
          <Button type="submit" className="sign-in-button">{busy === 'signin' ? recovery ? <><Spinner aria-hidden="true" /> Saving password…</> : <><Spinner aria-hidden="true" /> Signing in…</> : recovery ? 'Save password' : 'Sign in'}</Button>
          {!recovery && <Button type="button" variant="ghost" onClick={() => void recover()}>{busy === 'recover' ? <><Spinner aria-hidden="true" /> Sending recovery link…</> : 'Forgot password?'}</Button>}
          {recovery && <Button type="button" variant="ghost" onClick={onCancelRecovery}>Back to sign in</Button>}
        </fieldset>
      </form>
    </CardContent></Card></section>
  </main>
}
