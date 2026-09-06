import type { RpcContract, SchoolSettings } from './school-contract'

export function schoolSettingsIntent(version: number, fields: Pick<SchoolSettings, 'school_name' | 'motto' | 'address' | 'phone' | 'email'>): RpcContract['save_school_settings']['args'] {
  if (!Number.isSafeInteger(version) || version < 1) throw new Error('Reload the saved school settings before editing.')
  const name = fields.school_name.trim(), motto = fields.motto.trim(), address = fields.address.trim(), phone = fields.phone.trim(), email = fields.email.trim()
  if (!name || name.length > 120) throw new Error('School name must contain 1–120 characters.')
  if (motto.length > 240 || address.length > 500 || phone.length > 80 || email.length > 254) throw new Error('A school detail exceeds the supported length.')
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Enter a valid school contact email or leave it blank.')
  return { p_version: version, p_name: name, p_motto: motto, p_address: address, p_phone: phone, p_email: email }
}
