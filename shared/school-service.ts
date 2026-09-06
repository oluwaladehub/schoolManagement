import type { RpcContract } from './school-contract'
type RpcTransport = { rpc(name: string, args: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }> }
export function createSchoolService(transport: RpcTransport) {
  return async function query<K extends keyof RpcContract>(name: K, args: RpcContract[K]['args']): Promise<RpcContract[K]['result']> {
    if (name === 'record_payment') {
      const payment = args as RpcContract['record_payment']['args']
      if (payment.p_payer !== 'parent' || typeof payment.p_student !== 'string' || !payment.p_student.trim() || payment.p_sponsor !== null) throw new Error('Select a student. Only student/parent fee payments are recorded.')
    }
    const { data, error } = await transport.rpc(name, args)
    if (error) throw new Error(error.message)
    return data as RpcContract[K]['result']
  }
}
export function internalLoginEmail(role: 'student' | 'teacher', identifier: string) {
  if (role === 'student') {
    const admission = identifier.trim().toUpperCase()
    if (!/^[A-Z0-9]+$/.test(admission)) throw new Error('Use the assigned admission number.')
    return `student.${admission.toLowerCase()}@login.wesley.invalid`
  }
  const phone = identifier.trim()
  if (!/^\+[1-9][0-9]{7,14}$/.test(phone)) throw new Error('Use the assigned international phone number.')
  return `teacher.${phone.slice(1)}@login.wesley.invalid`
}
