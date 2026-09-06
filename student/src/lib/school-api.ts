import { supabase } from './supabase'
import { createSchoolService, internalLoginEmail } from '../../../shared/school-service'
import type { RpcContract } from '../../../shared/school-contract'
export * from '../../../shared/school-contract'
export function client() { if (!supabase) throw new Error('Configure the same Supabase project used by the school portals.'); return supabase }
export const schoolRpc = async <K extends keyof RpcContract>(name: K, args: RpcContract[K]['args']) => createSchoolService(client())(name, args)
export const studentLoginEmail = (admission: string) => internalLoginEmail('student', admission)
export const message = (error: unknown) => error instanceof Error ? error.message : 'The request failed. Please retry.'
export const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value)
export const periodLabel = (period: { session: string; term: number }) => `${period.session} · Term ${period.term}`
