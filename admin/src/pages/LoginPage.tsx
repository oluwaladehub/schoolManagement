import { useState } from 'react'
import { LockKeyhole, ShieldCheck } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { client, message } from '@/lib/school-api'
export function LoginPage({ configurationError = '', recovery = false, onRecovered }: { configurationError?: string; recovery?: boolean; onRecovered?: () => void }) {
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('')
  const [notice, setNotice] = useState(''); const [busy, setBusy] = useState(false)
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setNotice('')
    try {
      const result = recovery ? await client().auth.updateUser({ password }) : await client().auth.signInWithPassword({ email: email.trim(), password })
      if (result.error) throw result.error
      setPassword(''); if (recovery) onRecovered?.()
    } catch (e) { setNotice(message(e)) } finally { setBusy(false) }
  }
  async function recover() {
    if (!email.trim()) { setNotice('Enter your administrator email first.'); return }
    setBusy(true)
    try { const { error } = await client().auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password` }); if (error) throw error; setNotice('If this email has an account, a recovery link will be sent.') } catch (e) { setNotice(message(e)) } finally { setBusy(false) }
  }
  return <main className="login-page">
    <section className="login-brand"><div className="login-pattern" /><div className="brand-lockup"><span className="brand-mark">W</span><div><strong>Wesley</strong><small>Nursery & Primary School</small></div></div><div className="login-message"><span className="secure-pill"><ShieldCheck /> Authorised personnel only</span><h1>Lead the school<br />with <em>clarity.</em></h1><p>One shared source for school records, academics and finances.</p></div></section>
    <section className="login-form-wrap"><Card className="auth-card"><CardHeader><div className="auth-icon"><LockKeyhole /></div><CardTitle>{recovery ? 'Set a new password' : 'Welcome back'}</CardTitle><CardDescription>Wesley administrator access</CardDescription></CardHeader><CardContent>
      <form onSubmit={submit} className="auth-form">
        {!recovery && <><label htmlFor="email">Email address</label><Input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></>}
        <label htmlFor="password">{recovery ? 'New password (at least 12 characters)' : 'Password'}</label><Input id="password" type="password" autoComplete={recovery ? 'new-password' : 'current-password'} minLength={recovery ? 12 : undefined} required value={password} onChange={e => setPassword(e.target.value)} />
        {(configurationError || notice) && <p className="form-error" role="status">{notice || configurationError}</p>}
        <Button type="submit" disabled={busy} className="sign-in-button">{busy ? 'Please wait…' : recovery ? 'Save password' : 'Sign in securely'}</Button>
        {!recovery && <Button type="button" variant="ghost" disabled={busy} onClick={() => void recover()}>Forgot password?</Button>}
      </form>
    </CardContent></Card><p className="auth-note">Accounts are created by an administrator. There is no public signup.</p></section>
  </main>
}
