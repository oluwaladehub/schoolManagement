import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { supabase } from './supabase'
import { isExpiredSession } from './auth-errors'
import { client, message, realtimeTables, type SchoolContext } from './school-api'
import { isAccessFailure, refreshDelay } from './refresh-policy'
type State = { context: SchoolContext | null; selected: string; select: (id: string) => void; revision: number; refresh: () => void; connection: string; error: string }
const Context = createContext<State | null>(null)
export function SchoolProvider({ children, onAccessLost }: { children: ReactNode; onAccessLost: () => void }) {
  const [context, setContext] = useState<SchoolContext | null>(null)
  const [selected, select] = useState('')
  const [revision, setRevision] = useState(0)
  const [connection, setConnection] = useState('Connecting')
  const [error, setError] = useState('')
  const failures = useRef(0)
  const refresh = useCallback(() => setRevision(v => v + 1), [])
  useEffect(() => {
    let alive = true
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 12000)
    async function load() {
      try {
        // App verifies admin access. This RPC independently checks admin permissions
        // on the server; refreshing school data does not require another Auth call.
        const { data, error: loadError } = await client().rpc('admin_school_context', {}).abortSignal(controller.signal)
        if (loadError) throw loadError
        if (alive) { failures.current = 0; setContext(data); select(v => v || data.state.active_period_id); setError('') }
      } catch (e) { if (alive) { failures.current++; if (isExpiredSession(e) || isAccessFailure(e)) onAccessLost(); else setError(controller.signal.aborted ? 'The refresh timed out. Check your connection and try again.' : message(e)) } }
      finally { clearTimeout(timeout) }
    }
    void load(); return () => { alive = false; clearTimeout(timeout); controller.abort() }
  }, [revision, onAccessLost])
  useEffect(() => {
    if (!supabase) return
    let alive = true
    let connected = false
    let timer: ReturnType<typeof setTimeout>
    let poll: ReturnType<typeof setTimeout>
    let lastRefresh = Date.now()
    const visibleAndOnline = () => navigator.onLine && document.visibilityState === 'visible'
    const update = () => { if (alive && visibleAndOnline()) { lastRefresh = Date.now(); refresh() } }
    const invalidate = () => { clearTimeout(timer); timer = setTimeout(update, 250) }
    const schedule = () => {
      clearTimeout(poll)
      poll = setTimeout(() => { update(); schedule() }, refreshDelay(connected, failures.current))
    }
    const channel = realtimeTables.reduce((c, table) => c.on('postgres_changes', { event: '*', schema: 'public', table }, invalidate), supabase.channel('shared-school-admin'))
      .subscribe(status => { if (!alive) return; connected = status === 'SUBSCRIBED'; setConnection(connected ? 'Realtime connected' : 'Realtime disconnected · polling'); schedule() })
    schedule()
    const focus = () => { if (Date.now() - lastRefresh >= 30000) invalidate() }
    const online = () => { failures.current = 0; invalidate(); schedule() }
    const offline = () => setConnection('Offline · waiting to reconnect')
    window.addEventListener('offline', offline)
    window.addEventListener('online', online); window.addEventListener('focus', focus); document.addEventListener('visibilitychange', focus)
    return () => { alive = false; clearTimeout(timer); clearTimeout(poll); window.removeEventListener('offline', offline); window.removeEventListener('online', online); window.removeEventListener('focus', focus); document.removeEventListener('visibilitychange', focus); void supabase?.removeChannel(channel) }
  }, [refresh])
  return <Context.Provider value={{ context, selected, select, revision, refresh, connection: error ? 'Refresh failed · data may be stale' : connection, error }}>{children}</Context.Provider>
}
// eslint-disable-next-line react-refresh/only-export-components
export function useSchool() { const value = useContext(Context); if (!value) throw new Error('Missing school provider'); return value }
