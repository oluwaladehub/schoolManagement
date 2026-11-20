import { LoadingState } from './components/ui/loading-state'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'
import { supabase } from '@/lib/supabase'
import { SchoolProvider } from '@/lib/school-state'
import { authMessage, isExpiredSession } from '@/lib/auth-errors'
import { withAuthTimeout } from '@/lib/auth-timeout'
import { Button } from '@/components/ui/button'
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then(m => ({ default: m.DashboardPage })))
const StudentsPage = lazy(() => import('@/pages/StudentsPage').then(m => ({ default: m.StudentsPage })))
const ManagementPage = lazy(() => import('@/pages/ManagementPage').then(m => ({ default: m.ManagementPage })))
const TeachersPage = lazy(() => import('@/pages/TeachersPage').then(m => ({ default: m.TeachersPage })))
const ClassesPage = lazy(() => import('@/pages/ClassesPage').then(m => ({ default: m.ClassesPage })))
const SubjectsPage = lazy(() => import('@/pages/SubjectsPage').then(m => ({ default: m.SubjectsPage })))
const ResultsPage = lazy(() => import('@/pages/ResultsPage').then(m => ({ default: m.ResultsPage })))
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then(m => ({ default: m.ReportsPage })))
const OldDebtPage = lazy(() => import('@/pages/OldDebtPage').then(m => ({ default: m.OldDebtPage })))
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then(m => ({ default: m.SettingsPage })))
function App() {
  const [status, setStatus] = useState<'loading' | 'out' | 'admin' | 'error'>('loading')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [recovery, setRecovery] = useState(window.location.pathname === '/reset-password')
  const request = useRef(0)
  const signingOut = useRef(false)
  const [attempt, setAttempt] = useState(0)
  const signOut = useCallback(async () => {
    if (signingOut.current) return false
    signingOut.current = true
    request.current++
    setStatus('loading')
    setError('')
    setSuccess('')
    try {
      const result = await withAuthTimeout(supabase!.auth.signOut({ scope: 'local' }))
      if (result?.error) throw result.error
      setStatus('out')
      return true
    } catch (e) { setError(authMessage(e)); setStatus('error'); return false }
    finally { signingOut.current = false }
  }, [])
  const accessLost = useCallback(() => { void signOut().then(ok => { if (ok) setError('Your administrator access has ended. Please sign in again.') }) }, [signOut])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    let verifying = false
    let verifiedAt = 0
    let verifiedUser = ''
    async function verify() {
      if (signingOut.current || verifying) return
      verifying = true
      const id = ++request.current
      try {
        const profile = await withAuthTimeout((async () => {
          // An empty browser session does not need a remote user lookup.
          const { data: sessionData, error: sessionError } = await supabase!.auth.getSession()
          if (sessionError) throw sessionError
          if (!sessionData.session) return null
          const { data, error: authError } = await supabase!.auth.getUser(sessionData.session.access_token)
          if (authError) throw authError
          if (!data.user) return null
          const { data: profile, error: profileError } = await supabase!.from('profiles').select('role,is_active').eq('id', data.user.id).maybeSingle()
          if (profileError) throw profileError
          return profile ?? { role: null, is_active: null }
        })())
        if (alive && id === request.current) {
          if (!profile) { setStatus('out'); setError(''); return }
          const allowed = profile?.role === 'admin' && profile.is_active
          if (allowed) verifiedAt = Date.now()
          setStatus(allowed ? 'admin' : 'out'); setError(allowed ? '' : profile?.is_active === false ? 'Your account is disabled. Contact your school administrator.' : 'This account does not have administrator access. Use your assigned portal.')
        }
      } catch (e) { if (alive && id === request.current) { setStatus(isExpiredSession(e) ? 'out' : 'error'); setError(authMessage(e)) } }
      finally { verifying = false }
    }
    void verify()
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!alive) return
      if (event === 'SIGNED_OUT') { request.current++; setStatus('out'); setError('You have been signed out. Please sign in to continue.'); return }
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      if (event === 'INITIAL_SESSION' || event === 'USER_UPDATED') return
      // Supabase can emit SIGNED_IN again when a tab regains focus.
      // Data refreshes independently recheck admin access on the server.
      const user = session?.user.id ?? ''
      if (user && user === verifiedUser && Date.now() - verifiedAt < 60000) return
      if (user !== verifiedUser) { verifiedUser = user; verifiedAt = 0; request.current++; verifying = false }
      // Auth callbacks must not await another Auth operation.
      setTimeout(() => { if (alive) void verify() }, 0)
    })
    const reconnect = () => { if (alive && document.visibilityState === 'visible' && Date.now() - verifiedAt >= 60000) void verify() }
    window.addEventListener('online', reconnect)
    document.addEventListener('visibilitychange', reconnect)
    return () => { alive = false; listener.subscription.unsubscribe(); window.removeEventListener('online', reconnect); document.removeEventListener('visibilitychange', reconnect) }
  }, [attempt])
  if (!supabase) return <LoginPage unavailable configurationError="Administrator sign-in is currently unavailable. Contact your school administrator." />
  if (recovery) return <LoginPage key="recovery" recovery onCancelRecovery={() => { void signOut().then(ok => { if (ok) { setRecovery(false); window.history.replaceState(null, '', '/login') } }) }} onRecovered={async () => { const ok = await signOut(); if (!ok) throw new Error('Sign-out failed'); setRecovery(false); window.history.replaceState(null, '', '/login'); setError(''); setSuccess('Your password has been updated. Sign in with your new password.') }} />
  if (status === 'error') return <main className="setup-state"><section className="session-error" role="alert"><h1>Unable to verify your session</h1><p>{error}</p><div className="action-row"><Button onClick={() => { setStatus('loading'); setAttempt(v => v + 1) }}>Try again</Button><Button variant="outline" onClick={() => void signOut()}>Sign out</Button></div></section></main>
  if (status === 'loading') return <LoadingState variant="screen" label="Opening workspace" />
  if (status !== 'admin') return <LoginPage configurationError={error} successMessage={success} />
  return <SchoolProvider onAccessLost={accessLost}><Suspense fallback={<LoadingState variant="screen" label="Opening workspace" />}><Routes>
    <Route path="/dashboard" element={<DashboardPage onSignOut={signOut} />} />
    <Route path="/students" element={<StudentsPage onSignOut={signOut} />} />
    <Route path="/teachers" element={<TeachersPage onSignOut={signOut} />} />
    <Route path="/classes" element={<ClassesPage onSignOut={signOut} />} />
    <Route path="/subjects" element={<SubjectsPage onSignOut={signOut} />} />
    <Route path="/results" element={<ResultsPage onSignOut={signOut} />} />
    <Route path="/reports" element={<ReportsPage onSignOut={signOut} />} />
    <Route path="/old-debt" element={<OldDebtPage onSignOut={signOut} />} />
    <Route path="/settings" element={<SettingsPage onSignOut={signOut} />} />
    <Route path="/manage/:section" element={<ManagementPage onSignOut={signOut} />} />
    <Route path="*" element={<Navigate to="/dashboard" replace />} />
  </Routes></Suspense></SchoolProvider>
}
export default App
