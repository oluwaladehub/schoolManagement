import { LoadingState } from './components/ui/loading-state'
import { Spinner } from './components/ui/spinner'
import { useCallback, useEffect, useState } from 'react'
import { LoginPage } from './pages/LoginPage'
import { DashboardPage } from './pages/DashboardPage'
import { StudentsPage } from './pages/StudentsPage'
import { StaffPage } from './pages/StaffPage'
import { FeesPage } from './pages/FeesPage'
import { SubjectsPage } from './pages/SubjectsPage'
import { GuardiansPage } from './pages/GuardiansPage'
import { ResultsPage } from './pages/ResultsPage'
import { OldDebtPage } from './pages/OldDebtPage'
import { GalleryPage } from './pages/GalleryPage'
import { SecretaryLayout } from './components/SecretaryLayout'
import { client, message, schoolRpc, watchSchoolRecords, type SchoolContext } from './lib/school-api'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { SecretaryPage, SecretaryProfile } from './types'
import './App.css'

const basePath = import.meta.env.BASE_URL.replace(/\/$/, '')
const stripBase = (pathname: string) => (basePath && pathname.startsWith(basePath) ? pathname.slice(basePath.length) || '/' : pathname)
const pageFromPath = (): SecretaryPage => {
  const page = stripBase(window.location.pathname).split('/')[1] as SecretaryPage
  return ['students', 'staff', 'fees', 'old-debt', 'subjects', 'guardians', 'results', 'gallery'].includes(page) ? page : 'dashboard'
}
function App() {
  const [status, setStatus] = useState<'loading' | 'out' | 'secretary'>('loading'), [error, setError] = useState('')
  const [profile, setProfile] = useState<SecretaryProfile | null>(null), [recovery, setRecovery] = useState(stripBase(window.location.pathname) === '/reset-password')
  const signOut = useCallback(() => { setStatus('out'); setProfile(null); void supabase?.auth.signOut() }, [])
  useEffect(() => {
    if (!supabase) return
    let alive = true, request = 0
    async function verify() {
      const id = ++request
      try {
        const auth = await client().auth.getUser()
        if (auth.error) { if (auth.error.name === 'AuthSessionMissingError' || auth.error.status === 401 || auth.error.status === 403) { if (alive && id === request) setStatus('out'); return } throw auth.error }
        if (!auth.data.user) { if (alive && id === request) setStatus('out'); return }
        const result = await client().from('profiles').select('display_name,email,role,is_active').eq('id', auth.data.user.id).single()
        if (result.error) throw result.error
        if (!result.data.is_active || result.data.role !== 'secretary') { if (alive && id === request) { setStatus('out'); setError('This workspace requires an active secretary account.') }; return }
        if (alive && id === request) { setProfile({ id: auth.data.user.id, display_name: result.data.display_name, email: result.data.email }); setStatus('secretary'); setError('') }
      } catch (error) { if (alive && id === request) { setStatus('out'); setError(message(error)) } }
    }
    void verify()
    const listener = supabase.auth.onAuthStateChange(event => { if (event === 'SIGNED_OUT') { request++; setProfile(null); setStatus('out'); return }; if (event === 'PASSWORD_RECOVERY') setRecovery(true); setTimeout(() => { if (alive) void verify() }, 0) })
    const online = () => void verify()
    window.addEventListener('online', online)
    return () => { alive = false; listener.data.subscription.unsubscribe(); window.removeEventListener('online', online) }
  }, [])
  if (!isSupabaseConfigured) return <LoginPage error="Configure secetary/.env.local with the same Supabase URL and publishable key as admin." />
  if (recovery) return <LoginPage recovery recovered={() => { setRecovery(false); window.history.replaceState(null, '', `${basePath}/login`); signOut() }} />
  if (status === 'loading') return <LoadingState variant="screen" label="Checking secretary access" />
  if (status !== 'secretary' || !profile) return <LoginPage error={error} />
  return <SecretaryWorkspace profile={profile} signOut={signOut} />
}
function SecretaryWorkspace({ profile, signOut }: { profile: SecretaryProfile; signOut: () => void }) {
  const [context, setContext] = useState<SchoolContext | null>(null), [revision, setRevision] = useState(0), [error, setError] = useState('')
  const [connection, setConnection] = useState('Connecting'), [page, setPage] = useState<SecretaryPage>(pageFromPath)
  const refresh = useCallback(() => setRevision(value => value + 1), [])
  useEffect(() => watchSchoolRecords(refresh, setConnection), [refresh])
  useEffect(() => { let alive = true; void schoolRpc('school_context', {}).then(next => { if (alive) { setContext(next); setError('') } }).catch(error => { if (alive) setError(`Could not refresh the school workspace: ${message(error)}`) }); return () => { alive = false } }, [revision])
  useEffect(() => { const pop = () => setPage(pageFromPath()); window.addEventListener('popstate', pop); return () => window.removeEventListener('popstate', pop) }, [])
  const navigate = (next: SecretaryPage) => { const path = `${basePath}/${next}`; if (window.location.pathname !== path) window.history.pushState(null, '', path); setPage(next); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  if (!context) return <main className="ui-loading-screen">{error ? <div className="ui-loading-error"><p role="alert">{error}</p><button className="primary-button" onClick={refresh}>Retry</button></div> : <Spinner aria-label="Loading school records" />}</main>
  const props = { context, profile, revision, refresh, navigate }
  const pages: Record<SecretaryPage, React.ReactNode> = { dashboard: <DashboardPage {...props} />, students: <StudentsPage {...props} />, staff: <StaffPage {...props} />, fees: <FeesPage {...props} />, 'old-debt': <OldDebtPage {...props} />, subjects: <SubjectsPage {...props} />, guardians: <GuardiansPage {...props} />, results: <ResultsPage {...props} />, gallery: <GalleryPage {...props} /> }
  return <SecretaryLayout context={context} profile={profile} page={page} connection={connection} error={error} navigate={navigate} signOut={signOut}>{pages[page]}</SecretaryLayout>
}
export default App
