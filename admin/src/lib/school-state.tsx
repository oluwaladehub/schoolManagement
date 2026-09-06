import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { client, message, realtimeTables, rpc, type SchoolContext } from './school-api'
type State = { context: SchoolContext | null; selected: string; select: (id: string) => void; revision: number; refresh: () => void; connection: string; error: string }
const Context = createContext<State | null>(null)
export function SchoolProvider({ children, onAccessLost }: { children: ReactNode; onAccessLost: () => void }) {
  const [context, setContext] = useState<SchoolContext | null>(null)
  const [selected, select] = useState('')
  const [revision, setRevision] = useState(0)
  const [connection, setConnection] = useState('Connecting')
  const [error, setError] = useState('')
  const refresh = useCallback(() => setRevision(v => v + 1), [])
  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const auth = await client().auth.getUser()
        if (auth.error) throw auth.error
        if (!auth.data.user) { if (alive) onAccessLost(); return }
        const { data: profile, error: profileError } = await client().from('profiles').select('role,is_active').eq('id', auth.data.user.id).single()
        if (profileError) throw new Error(profileError.message)
        if (!profile?.is_active || profile.role !== 'admin') { if (alive) onAccessLost(); return }
        const data = await rpc('school_context', {})
        if (alive) { setContext(data); select(v => v || data.state.active_period_id); setError('') }
      } catch (e) { if (alive) setError(message(e)) }
    }
    void load(); return () => { alive = false }
  }, [revision, onAccessLost])
  useEffect(() => {
    if (!supabase) return
    let timer: ReturnType<typeof setTimeout>
    const invalidate = () => { clearTimeout(timer); timer = setTimeout(refresh, 250) }
    const channel = realtimeTables.reduce((c, table) => c.on('postgres_changes', { event: '*', schema: 'public', table }, invalidate), supabase.channel('shared-school-admin'))
      .subscribe(status => { setConnection(status === 'SUBSCRIBED' ? 'Realtime connected' : 'Realtime disconnected · polling'); if (status === 'SUBSCRIBED') invalidate() })
    const poll = setInterval(refresh, 30000)
    const focus = () => { if (document.visibilityState === 'visible') refresh() }
    const offline = () => setConnection('Offline · waiting to reconnect')
    window.addEventListener('offline', offline)
    window.addEventListener('online', focus); window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus)
    return () => { clearTimeout(timer); clearInterval(poll); window.removeEventListener('offline', offline); window.removeEventListener('online', focus); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); void supabase?.removeChannel(channel) }
  }, [refresh])
  return <Context.Provider value={{ context, selected, select, revision, refresh, connection: error ? 'Refresh failed · data may be stale' : connection, error }}>{children}</Context.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useSchool() { const value = useContext(Context); if (!value) throw new Error('Missing school provider'); return value }
