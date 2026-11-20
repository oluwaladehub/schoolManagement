import { Spinner } from '@/components/ui/spinner'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { StudentPicker } from './Operations'
import { useSchool } from '@/lib/school-state'
import { useAction } from '@/lib/use-action'
import { client, message, rpc } from '@/lib/school-api'
import { generatePassword } from '../../../../shared/password'
type Account = { id: string; role: string; display_name: string; login_identifier: string; profile_id: string | null }
type Teacher = { id: string; name: string }
export function AccountManager() {
  const [params] = useSearchParams(); const { revision } = useSchool(); const action = useAction()
  const [role, setRole] = useState(params.has('teacher') ? 'teacher' : 'student'); const [student, setStudent] = useState(params.get('student') ?? ''); const [teacher, setTeacher] = useState(params.get('teacher') ?? ''); const [teacherQuery, setTeacherQuery] = useState(''); const [teachers, setTeachers] = useState<Teacher[]>([]); const [teacherPage, setTeacherPage] = useState(0); const [teacherTotal, setTeacherTotal] = useState(0)
  const [identifier, setIdentifier] = useState(''); const [name, setName] = useState(''); const [password, setPassword] = useState(''); const [reset, setReset] = useState<Account | null>(null)
  const [secret, setSecret] = useState<{ identifier: string; password: string } | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const [page, setPage] = useState(0); const [rows, setRows] = useState<Account[]>([]); const [total, setTotal] = useState(0); const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    void client().from('account_provisioning').select('id,role,display_name,login_identifier,profile_id', { count: 'exact' }).order('created_at', { ascending: false }).order('id').range(page * 50, page * 50 + 49).then(({ data, error, count }) => { if (alive) { if (error) setError(error.message); else { setRows(data); setTotal(count ?? 0); setError('') } } })
    return () => { alive = false }
  }, [page, revision])
  useEffect(() => {
    let alive = true
    void client().from('teachers').select('id,name', { count: 'exact' }).ilike('name', `%${teacherQuery}%`).order('name').order('id').range(teacherPage * 50, teacherPage * 50 + 49).then(({ data, error, count }) => { if (alive) { if (error) setError(error.message); else { setTeachers(data); setTeacherTotal(count ?? 0) } } })
    return () => { alive = false }
  }, [teacherQuery, teacherPage, revision])
  function submit(e: React.FormEvent) {
    e.preventDefault(); setSecret(null)
    void action.run(async () => {
      const { data: session, error: sessionError } = await client().auth.getSession()
      if (sessionError || !session.session?.access_token) throw new Error('Your admin session expired. Sign in again before creating an account.')
      const { data, error } = await client().functions.invoke('account-management', { headers: { Authorization: `Bearer ${session.session.access_token}` }, body: reset ? { action: 'reset', userId: reset.profile_id, password } : { action: 'create', role, subjectId: role === 'student' ? student : role === 'teacher' ? teacher : null, identifier, name, password } })
      if (error) {
        let text = message(error)
        if (error.context instanceof Response) { try { const body = await error.context.json(); text = body.error || text } catch { /* Response may already be consumed. */ } }
        if (error.name === 'FunctionsFetchError' || /failed to send a request to the edge function/i.test(text)) text = 'The account service could not be reached. Confirm account-management is deployed and this exact admin URL is included in ALLOWED_ORIGINS.'
        throw new Error(text)
      }
      if (data.error) throw new Error(data.error)
      if (data.status === 'created' || data.status === 'reset') setSecret({ identifier: reset?.login_identifier ?? data.identifier, password })
      setPassword(''); setReset(null)
      if (data.warning) return data.warning
      return data.status === 'exists' ? 'This account already exists. Its password was NOT changed. Use the separate Reset action.' : data.status === 'recovered' ? 'Account linking recovered. This request did NOT change its existing password. Use Reset if needed.' : 'Account saved. Share the displayed password securely, then dismiss it.'
    })
  }
  return <>
    <section className="management-panel"><h2>{reset ? `Reset ${reset.display_name}’s password` : 'Create an assigned login'}</h2><p>Students sign in with admission numbers; teachers with permanent international phone identifiers; secretaries with email. Contact edits never change these login identifiers.</p>
      <form className="management-form" onSubmit={submit}><fieldset disabled={action.busy}>
        {!reset && <><label>Role<select value={role} onChange={e => { setRole(e.target.value); setIdentifier(''); setPassword(''); setSecret(null) }}><option value="student">Student</option><option value="teacher">Teacher</option><option value="secretary">Secretary</option></select></label>
          {role === 'student' && <StudentPicker value={student} onChange={setStudent} />}
          {role === 'teacher' && <><label>Find teacher<input value={teacherQuery} onChange={e => { setTeacherQuery(e.target.value); setTeacherPage(0) }} /></label><label>Teacher record<select value={teacher} required onChange={e => setTeacher(e.target.value)}><option value="">Choose teacher</option>{teacher && !teachers.some(t => t.id === teacher) && <option value={teacher}>Selected · {teacher}</option>}{teachers.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label><div className="action-row"><Button type="button" variant="ghost" disabled={!teacherPage} onClick={() => setTeacherPage(v => v - 1)}>Previous teachers</Button><Button type="button" variant="ghost" disabled={(teacherPage + 1) * 50 >= teacherTotal} onClick={() => setTeacherPage(v => v + 1)}>More teachers</Button></div></>}
          {role !== 'student' && <label>{role === 'teacher' ? 'Permanent phone login (e.g. +2348012345678)' : 'Secretary email'}<input required type={role === 'teacher' ? 'tel' : 'email'} value={identifier} onChange={e => setIdentifier(e.target.value)} /></label>}
          {role === 'secretary' && <label>Secretary’s name<input required value={name} onChange={e => setName(e.target.value)} /></label>}
        </>}
        <label>Assigned password (at least 12 characters)<input required type={showPassword ? 'text' : 'password'} minLength={12} autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} /></label>
        <div className="action-row"><Button type="button" variant="outline" onClick={() => { setPassword(generatePassword()); setShowPassword(true); setSecret(null) }}>Generate password</Button><Button type="button" variant="ghost" aria-pressed={showPassword} onClick={() => setShowPassword(v => !v)}>{showPassword ? 'Hide password' : 'Show password'}</Button></div>
        <label className="check-label"><input type="checkbox" required /> {reset ? 'I intend to replace this account’s password.' : 'Create this login without resetting any existing account.'}</label><div className="action-row"><Button type="submit">{action.busy ? <><Spinner aria-hidden="true" /> Saving…</> : reset ? 'Reset password' : 'Create login'}</Button>{reset && <Button type="button" variant="outline" onClick={() => { setReset(null); setPassword(''); setSecret(null) }}>Cancel reset</Button>}</div>
      </fieldset></form><p role="status">{action.notice}</p>
      {secret && <div className="review-notice"><strong>One-time password display</strong><p>Login: {secret.identifier}</p><p>Password: <code>{secret.password}</code></p><Button onClick={() => setSecret(null)}>Dismiss password</Button></div>}
    </section>
    <section className="management-panel"><h2>Assigned accounts</h2>{error && <p className="students-error">{error}</p>}<div className="students-table-wrap"><table className="live-table"><thead><tr><th>Name</th><th>Role</th><th>Login identifier</th><th>Status</th><th>Actions</th></tr></thead><tbody>{rows.map(a => <tr key={a.id}><td>{a.display_name}</td><td>{a.role}</td><td>{a.login_identifier}</td><td>{a.profile_id ? 'Provisioned' : 'Pending / retry creation'}</td><td>{a.profile_id && <div className="action-row"><Button variant="outline" onClick={() => { setReset(a); setPassword(''); setSecret(null); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>Reset</Button><Button variant="ghost" disabled={action.busy} onClick={() => { if (window.confirm(`Disable access for ${a.display_name}?`)) void action.run(async () => { await rpc('set_account_active', { p_user: a.profile_id!, p_active: false }); return 'Account disabled.' }) }}>Disable</Button><Button variant="ghost" disabled={action.busy} onClick={() => void action.run(async () => { await rpc('set_account_active', { p_user: a.profile_id!, p_active: true }); return 'Account enabled.' })}>Enable</Button></div>}</td></tr>)}</tbody></table></div><div className="pagination"><Button variant="outline" disabled={!page} onClick={() => setPage(v => v - 1)}>Previous</Button><span>{total} accounts · Page {page + 1}</span><Button variant="outline" disabled={(page + 1) * 50 >= total} onClick={() => setPage(v => v + 1)}>Next</Button></div><p>Passwords are never loaded from the database. Pending provisioning can be retried using the same record and identifier.</p></section>
  </>
}
