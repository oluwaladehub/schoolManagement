import { supabase } from './supabase'
import { realtimeTables, type RpcContract } from '../../../shared/school-contract'
import { createSchoolService } from '../../../shared/school-service'
export * from '../../../shared/school-contract'
export function client() {
  if (!supabase) throw new Error('Configure the same Supabase project used by admin.')
  return supabase
}
export const message = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Please retry.'
export const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value)
export const periodLabel = (period: { session: string; term: number }) => `${period.session} · Term ${period.term}`
export async function schoolRpc<K extends keyof RpcContract>(name: K, args: RpcContract[K]['args']): Promise<RpcContract[K]['result']> {
  return createSchoolService(client())(name, args)
}
export function watchSchoolRecords(invalidate: () => void, statusChanged: (status: string) => void) {
  if (!supabase) { statusChanged('Not configured'); return () => {} }
  const client = supabase
  let timer: ReturnType<typeof setTimeout>
  const refresh = () => { clearTimeout(timer); timer = setTimeout(invalidate, 250) }
  const channel = realtimeTables.reduce((c, table) => c.on('postgres_changes', { event: '*', schema: 'public', table }, refresh), client.channel('shared-school-secretary'))
    .subscribe(status => { statusChanged(status === 'SUBSCRIBED' ? 'Realtime connected' : 'Realtime disconnected · polling'); if (status === 'SUBSCRIBED') refresh() })
  const poll = setInterval(invalidate, 30000)
  const focus = () => { if (document.visibilityState === 'visible') invalidate() }
  const offline = () => statusChanged('Offline · waiting to reconnect')
  window.addEventListener('offline', offline)
  window.addEventListener('focus', focus); window.addEventListener('online', focus); document.addEventListener('visibilitychange', focus)
  return () => { clearTimeout(timer); clearInterval(poll); window.removeEventListener('offline', offline); window.removeEventListener('focus', focus); window.removeEventListener('online', focus); document.removeEventListener('visibilitychange', focus); void client.removeChannel(channel) }
}
