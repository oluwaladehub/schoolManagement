import { lazy, Suspense, useCallback, useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { LoginPage } from '@/pages/LoginPage'
import { supabase } from '@/lib/supabase'
import { SchoolProvider } from '@/lib/school-state'
import { message } from '@/lib/school-api'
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
  const [status, setStatus] = useState<'loading' | 'out' | 'admin'>('loading')
  const [error, setError] = useState('')
  const [recovery, setRecovery] = useState(window.location.pathname === '/reset-password')
  const signOut = useCallback(() => { setStatus('out'); void supabase?.auth.signOut() }, [])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    let request = 0
    async function verify() {
      const id = ++request
      try {
        const { data, error: authError } = await supabase!.auth.getUser()
        if (authError) {
          if (authError.status === 401 || authError.status === 403 || authError.name === 'AuthSessionMissingError') { if (alive && id === request) setStatus('out'); return }
          throw authError
        }
        if (!data.user) { if (alive && id === request) setStatus('out'); return }
        const { data: profile, error: profileError } = await supabase!.from('profiles').select('role,is_active').eq('id', data.user.id).single()
        if (profileError) throw profileError
        if (alive && id === request) {
          const allowed = profile?.role === 'admin' && profile.is_active
          setStatus(allowed ? 'admin' : 'out'); setError(allowed ? '' : 'This portal is for administrators. Use your assigned portal.')
        }
      } catch (e) { if (alive && id === request) { setStatus(previous => previous === 'admin' ? 'admin' : 'out'); setError(message(e)) } }
    }
    void verify()
    const { data: listener } = supabase.auth.onAuthStateChange(event => {
      if (event === 'SIGNED_OUT') { request++; setStatus('out'); return }
      if (event === 'PASSWORD_RECOVERY') setRecovery(true)
      // Auth callbacks must not await another Auth operation.
      setTimeout(() => { if (alive) void verify() }, 0)
    })
    const reconnect = () => { if (alive) void verify() }
    window.addEventListener('online', reconnect)
    return () => { alive = false; listener.subscription.unsubscribe(); window.removeEventListener('online', reconnect) }
  }, [])
  if (!supabase) return <LoginPage configurationError="Configure admin/.env.local with the NEW Supabase project URL and publishable key. Public signup must stay disabled." />
  if (recovery) return <LoginPage recovery onRecovered={() => { setRecovery(false); window.history.replaceState(null, '', '/login'); signOut() }} />
  if (status === 'loading') return <main className="setup-state">Checking administrator access…</main>
  if (status !== 'admin') return <LoginPage configurationError={error} />
  return <SchoolProvider onAccessLost={signOut}><Suspense fallback={<main className="setup-state">Loading workspace…</main>}><Routes>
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
