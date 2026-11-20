import { supabase } from './supabase'
import type { RpcContract } from '../../../shared/school-contract'
import { createSchoolService } from '../../../shared/school-service'
export * from '../../../shared/school-contract'
export function client() {
  if (!supabase) throw new Error('Set the new project URL and publishable key in admin/.env.local. No demo data is used.')
  return supabase
}
export async function rpc<K extends keyof RpcContract>(name: K, args: RpcContract[K]['args']): Promise<RpcContract[K]['result']> {
  return createSchoolService(client())(name, args)
}
export function message(error: unknown) {
  const detail = error && typeof error === 'object' && 'message' in error && typeof error.message === 'string' ? error.message : ''
  if (/fetch|network|offline/i.test(detail)) return 'Unable to connect. Check your internet connection and try again.'
  return detail || 'The request failed. Please retry.'
}
export const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 2 }).format(value)
export const periodLabel = (p: { session: string; term: number }) => `${p.session} · Term ${p.term}`
