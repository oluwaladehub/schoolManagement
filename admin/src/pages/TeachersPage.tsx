import { Spinner } from '@/components/ui/spinner'
import { useState } from 'react'
import { Portrait, PhotoControl } from '@/components/academics/PhotoControl'
import { usePhotos } from '@/lib/use-photos'
import { Link } from 'react-router-dom'
import { Plus, Users } from 'lucide-react'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { Button } from '@/components/ui/button'
import { AcademicDrawer, ClassFilter, LoadState, Pager } from '@/components/academics/AcademicUi'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { useAction } from '@/lib/use-action'
import { periodLabel, rpc, type TeacherRecord } from '@/lib/school-api'

export function TeachersPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected } = useSchool()
  return <SchoolLayout onSignOut={onSignOut} title="Teachers & staff" subtitle="Staff records, term assignments and account access"><TeacherRegister key={selected} /></SchoolLayout>
}

function TeacherRegister() {
  const { selected, context } = useSchool()
  const [search, setSearch] = useState(''), [classId, setClass] = useState(''), [status, setStatus] = useState(''), [page, setPage] = useState(0)
  const [editing, setEditing] = useState<TeacherRecord | 'new' | null>(null)
  const { data, error } = useRpc('teacher_register', { p_period: selected, p_search: search, p_class: classId, p_status: status, p_offset: page * 50 }, !!selected)
  const portraits = usePhotos('staff', data?.records.map(t => t.id) ?? [])
  const period = context?.periods.find(p => p.id === selected)
  return <>
    <section className="management-panel academic-intro"><div><span className="academic-eyebrow"><Users size={18} /> People</span><h2>A connected staff directory</h2><p>Contact details and staff status are current. Class and subject assignments below belong to {period ? periodLabel(period) : 'the selected term'}.</p></div><Button onClick={() => setEditing('new')}><Plus size={18} /> Add staff</Button></section>
    <section className="management-panel"><div className="filter-row academic-filters"><label>Search staff<input type="search" placeholder="Name, title, phone or email" value={search} onChange={e => { setSearch(e.target.value); setPage(0) }} /></label><ClassFilter value={classId} change={v => { setClass(v); setPage(0) }} /><label>Status<select value={status} onChange={e => { setStatus(e.target.value); setPage(0) }}><option value="">All staff</option><option value="active">Active</option><option value="inactive">Inactive</option></select></label></div>
      <LoadState error={error} loading={!data} empty={data?.total === 0} />
      <div className="students-table-wrap"><table className="live-table academic-table"><thead><tr><th>Staff member</th><th>Contact</th><th>Age</th><th>Selected-term assignments</th><th>Status</th><th>Access</th></tr></thead><tbody>{data?.records.map(t => <tr key={t.id}><td><div className="person-name"><Portrait url={portraits.photos.find(p => p.id === t.id)?.url} name={t.name} /><button className="academic-name" onClick={() => setEditing(t)}>{t.name}</button></div><small>{t.title} · {t.is_teaching_staff ? 'Teaching' : 'Non-teaching'}</small></td><td>{t.phone_numbers.length ? t.phone_numbers.join(', ') : 'No phone recorded'}<small>{t.email || 'No email recorded'}</small></td><td>{t.age ?? '—'}</td><td><div className="academic-tags">{t.assignments.map(a => <span className="academic-tag" key={a.subject_id}>{a.class_name} · {a.subject}</span>)}{!t.assignments.length && <span className="academic-muted">Not assigned</span>}</div><Link to={`/subjects?teacher=${t.id}`}>Manage assignments</Link></td><td><span className={`academic-tag ${t.is_active ? 'is-positive' : ''}`}>{t.is_active ? 'Active' : 'Inactive'}</span></td><td><Link to={`/manage/accounts?teacher=${t.id}`}>{t.profile_id ? 'Manage login' : 'Create login'}</Link></td></tr>)}</tbody></table></div>
      {portraits.error && <p role="alert" className="students-error">Pictures could not load: {portraits.error}</p>}
      <Pager page={page} total={data?.total ?? 0} change={setPage} />
    </section>
    {editing && <StaffEditor record={editing === 'new' ? null : editing} close={() => setEditing(null)} />}
  </>
}

function StaffEditor({ record, close }: { record: TeacherRecord | null; close: () => void }) {
  const action = useAction()
  const [savedStaff, setSavedStaff] = useState<{ id: string; name: string } | null>(null)
  const [name, setName] = useState(record?.name ?? ''), [title, setTitle] = useState(record?.title ?? 'Teacher')
  const [phones, setPhones] = useState(record?.phone_numbers.join(', ') ?? ''), [email, setEmail] = useState(record?.email ?? '')
  const [birth, setBirth] = useState(record?.date_of_birth ?? ''), [active, setActive] = useState(record?.is_active ?? true), [teaching, setTeaching] = useState(record?.is_teaching_staff ?? true)
  if (savedStaff) return <AcademicDrawer title="Staff record saved" description="You can add an optional picture now or return to it later." close={close}><PhotoControl kind="staff" id={savedStaff.id} name={savedStaff.name} /><Button onClick={close}>Done</Button></AcademicDrawer>
  return <AcademicDrawer title={record ? record.name : 'Add staff member'} description="Operational profile · login credentials are managed separately" close={close} busy={action.busy}>
    <form className="management-form" onSubmit={e => { e.preventDefault(); void action.run(async () => {
      if (!name.trim() || !title.trim()) throw new Error('Name and staff title are required.')
      const id = await rpc('save_staff_profile', { p_id: record?.id ?? null, p_name: name.trim(), p_title: title.trim(), p_phones: phones.split(',').map(p => p.trim()).filter(Boolean), p_email: email.trim() || null, p_birth_date: birth || null, p_active: active, p_teaching: teaching, p_expected: record?.updated_at ?? null }); if (record) close(); else setSavedStaff({ id, name: name.trim() })
    }) }}><fieldset disabled={action.busy}>
      <label>Full name<input value={name} required onChange={e => setName(e.target.value)} /></label><label>Title / position<input value={title} required onChange={e => setTitle(e.target.value)} /></label><label>Phone numbers (separate with commas)<input type="tel" value={phones} onChange={e => setPhones(e.target.value)} /></label><label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} /></label><label>Date of birth (optional)<input type="date" value={birth} max={new Date().toLocaleDateString('en-CA')} onChange={e => setBirth(e.target.value)} /></label>
      <label className="check-label"><input type="checkbox" checked={teaching} onChange={e => setTeaching(e.target.checked)} /> Teaching staff</label><label className="check-label"><input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} /> Active staff member</label>
      <p className="academic-muted">Staff age is calculated from date of birth; school session changes do not increase it. Deactivation retains history and blocks teaching access. Login enable/disable is managed in Accounts.</p>
      <div className="action-row"><Button type="submit">{action.busy ? <><Spinner aria-hidden="true" /> Saving…</> : 'Save staff record'}</Button><Button type="button" variant="outline" onClick={close}>Cancel</Button></div>
    </fieldset></form><p role="status" className="operation-notice">{action.notice}</p>
    {record ? <PhotoControl kind="staff" id={record.id} name={record.name} /> : <p className="academic-muted">After saving, you can add an optional staff picture.</p>}
    {record && <Link to={`/manage/accounts?teacher=${record.id}`}>Open account management</Link>}
    {record && <section className="student-detail-section danger-zone"><h2>Delete staff member</h2><p>Removes this staff profile, subject assignments and login. Student results remain unchanged.</p><Button type="button" variant="destructive" disabled={action.busy} onClick={() => { if (!window.confirm(`Permanently delete ${record.name}? This cannot be undone.`)) return; void action.run(async () => { await rpc('delete_staff', { p_staff: record.id }); close(); return `${record.name} was deleted.` }) }}>{action.busy ? <><Spinner aria-hidden="true" /> Deleting…</> : 'Delete staff permanently'}</Button></section>}
  </AcademicDrawer>
}
