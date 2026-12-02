import { createClient } from 'npm:@supabase/supabase-js@2.112.4'
import { corsHeaders } from 'npm:@supabase/supabase-js@2.112.4/cors'

// Never use a service-role client in a browser. Verify the caller independently.
Deno.serve(async (request: Request) => {
  const origin = request.headers.get('origin') ?? ''
  const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map(s => s.trim())
  // Keep the new local admin port compatible with existing origin settings.
  for (const host of ['localhost', '127.0.0.1']) {
    if (allowed.includes(`http://${host}:5174`)) allowed.push(`http://${host}:5178`)
  }
  const cors = { ...corsHeaders, 'Access-Control-Allow-Origin': allowed.includes(origin) ? origin : '', 'Vary': 'Origin' }
  const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: cors })
  if (origin && !allowed.includes(origin)) return reply({ error: 'Origin is not allowed' }, 403)
  if (request.method === 'OPTIONS') return new Response(null, { headers: cors })
  if (request.method !== 'POST') return reply({ error: 'POST required' }, 405)
  const server = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false, autoRefreshToken: false } })
  try {
    const jwt = request.headers.get('authorization')?.replace(/^Bearer /i, '')
    if (!jwt) return reply({ error: 'Authentication required' }, 401)
    const { data: auth, error: authError } = await server.auth.getUser(jwt)
    if (authError || !auth.user) return reply({ error: 'Invalid session' }, 401)
    const { data: actor } = await server.from('profiles').select('role,is_active').eq('id', auth.user.id).single()
    if (actor?.role !== 'admin' || !actor.is_active) return reply({ error: 'Admin access required' }, 403)
    const input = await request.json()
    const password = input.password
    if (typeof password !== 'string' || password.length < 12 || new TextEncoder().encode(password).length > 72) return reply({ error: 'Use a password of at least 12 characters and at most 72 UTF-8 bytes' }, 400)
    if (input.action === 'reset') {
      const { data: profile } = await server.from('profiles').select('id,role').eq('id', input.userId).single()
      if (!profile || !['student', 'teacher', 'secretary'].includes(profile.role)) return reply({ error: 'Choose a student, teacher or secretary account' }, 400)
      // Write audit intent first; no password or password hash is ever written to audit data.
      const { error: auditError } = await server.rpc('audit_password_reset', { p_actor: auth.user.id, p_user: profile.id })
      if (auditError) throw auditError
      const { error } = await server.auth.admin.updateUserById(profile.id, { password })
      const { error: completionError } = await server.rpc('finish_password_reset', { p_actor: auth.user.id, p_user: profile.id, p_succeeded: !error })
      if (error) return reply({ error: 'Password reset failed. Retry the explicit reset action.' }, 400)
      if (completionError) return reply({ status: 'reset', userId: profile.id, warning: 'Password changed; completion audit could not be written. The audit request remains recorded.' })
      return reply({ status: 'reset', userId: profile.id })
    }
    if (input.action !== 'create') return reply({ error: 'Choose create or reset explicitly' }, 400)
    const { data: reservation, error } = await server.rpc('reserve_account', { p_actor: auth.user.id, p_role: input.role, p_subject: input.subjectId || null, p_identifier: input.identifier || '', p_name: input.name || '' })
    if (error) return reply({ error: error.message }, 400)
    if (reservation.profile_id) return reply({ status: 'exists', userId: reservation.profile_id, identifier: reservation.login_identifier })
    let { data: existing, error: lookupError } = await server.rpc('provisioned_auth_user', { p_reservation: reservation.id })
    if (lookupError) throw lookupError
    let created = false
    if (!existing) {
      const { data, error: createError } = await server.auth.admin.createUser({ email: reservation.auth_email, password, email_confirm: true, app_metadata: { provisioning_id: reservation.id } })
      if (createError) {
        // Recover a competing/retried request without resetting its password.
        const lookup = await server.rpc('provisioned_auth_user', { p_reservation: reservation.id })
        if (lookup.error || !lookup.data) return reply({ error: 'Account creation failed; retry to recover the same reservation.' }, 400)
        existing = lookup.data
      } else { existing = { id: data.user.id, matches: true }; created = true }
    }
    if (!existing.matches) return reply({ error: 'Email is already used by a different identity; no password was changed.' }, 409)
    const { error: completeError } = await server.rpc('complete_account', { p_actor: auth.user.id, p_reservation: reservation.id, p_user: existing.id })
    if (completeError) return reply({ error: 'Auth account reserved but linking is incomplete. Retry creation with the same record; do not create another identity.' }, 409)
    return reply({ status: created ? 'created' : 'recovered', userId: existing.id, identifier: reservation.login_identifier })
  } catch {
    // Deliberately do not log request bodies, credentials or Auth responses.
    return reply({ error: 'Account operation failed. Retry the same action or check server configuration.' }, 500)
  }
})
