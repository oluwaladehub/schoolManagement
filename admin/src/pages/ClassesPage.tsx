import { Spinner } from '@/components/ui/spinner'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BookOpen, GraduationCap, Users } from 'lucide-react'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { Button } from '@/components/ui/button'
import { AcademicDrawer, LoadState, Pager, TeacherPicker } from '@/components/academics/AcademicUi'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { useAction } from '@/lib/use-action'
import { money, rpc, type ClassRecord } from '@/lib/school-api'

export function ClassesPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected } = useSchool()
  return <SchoolLayout onSignOut={onSignOut} title="Classes" subtitle="Classrooms, enrolment and teaching coverage for the selected term"><ClassRegister key={selected} /></SchoolLayout>
}

function ClassRegister() {
  const { selected, context } = useSchool()
  const { data, error } = useRpc('class_register', { p_period: selected }, !!selected)
  const [opened, setOpened] = useState<ClassRecord | null>(null)
  return <>
    <p className="review-notice">The Pre-Nursery → Basic 6 class ladder is shared with fees and promotion rules. Promotions happen through <Link to="/manage/periods">Terms & sessions</Link>, not by changing class order here.</p>
    <LoadState error={error} loading={!data} />
    <div className="academic-class-grid">{data?.map(c => <article className="academic-class-card" key={c.id}><div className="academic-card-heading"><span className="academic-icon"><GraduationCap /></span><span className="academic-tag">{c.next_class_id ? `Next: ${context?.classes.find(n => n.id === c.next_class_id)?.name ?? c.next_class_id}` : 'Final class'}</span></div><h2>{c.name}</h2><p>{c.lead_teacher || 'Class teacher not assigned'}</p><div className="academic-class-count"><strong>{c.students}</strong><span>active pupils{c.capacity !== null ? ` / ${c.capacity} places` : ' · capacity not set'}</span></div>{c.capacity !== null && c.students > c.capacity && <p className="academic-warning">Enrolment exceeds the recorded capacity.</p>}<div className="academic-card-facts"><span><BookOpen size={17} /> {c.subjects} subjects</span><span><Users size={17} /> {c.teachers} assigned staff</span></div><Button variant="outline" onClick={() => setOpened(c)}>View class & settings</Button></article>)}</div>
    {opened && <ClassDetails record={opened} close={() => setOpened(null)} />}
  </>
}

function ClassDetails({ record, close }: { record: ClassRecord; close: () => void }) {
  const { selected, context } = useSchool(), action = useAction()
  const current = selected === context?.state.active_period_id
  const [capacity, setCapacity] = useState(record.capacity?.toString() ?? ''), [teacher, setTeacher] = useState(record.lead_teacher_id ?? ''), [page, setPage] = useState(0)
  const roster = useRpc('result_register', { p_period: selected, p_class: record.id, p_offset: page * 50 })
  return <AcademicDrawer title={record.name} description="Selected-term class details and enrolled pupils" close={close} busy={action.busy}>
    <div className="academic-detail-grid"><div><small>Active pupils</small><strong>{record.students}</strong></div><div><small>Tuition reference</small><strong>{record.tuition === null ? 'Not configured' : money(record.tuition)}</strong></div><div><small>Class teacher</small><strong>{record.lead_teacher || 'Not assigned'}</strong></div></div>
    <p>Tuition is a schedule reference, not the amount every parent owes. Approved sponsorship and individual billing rules apply. <Link to="/manage/fees">Review fee schedule</Link></p>
    {current ? <form className="management-form academic-section" onSubmit={e => { e.preventDefault(); void action.run(async () => { const places = capacity.trim() === '' ? null : Number(capacity); if (places !== null && (!Number.isInteger(places) || places < 0)) throw new Error('Capacity must be a non-negative whole number.'); await rpc('save_class_settings', { p_class: record.id, p_period: selected, p_capacity: places, p_teacher: teacher || null, p_expected: record.updated_at }); close() }) }}><h3>Class settings</h3><fieldset disabled={action.busy}><label>Capacity (leave blank if not set)<input type="number" min={0} step={1} value={capacity} onChange={e => setCapacity(e.target.value)} /></label><TeacherPicker value={teacher} change={setTeacher} optional label="Class teacher" selectedName={record.lead_teacher ?? undefined} /><p className="academic-muted">Class leadership is separate from subject access. Assign teaching subjects on the Subjects page. Settings are saved for this term only.</p><Button type="submit">{action.busy ? <><Spinner aria-hidden="true" /> Saving…</> : 'Save class settings'}</Button></fieldset><p role="status">{action.notice}</p></form> : <p className="review-notice">Historical class settings are read-only.</p>}
    <section className="academic-section"><div className="academic-section-heading"><h3>Enrolled pupils</h3><Link to={`/results?class=${record.id}`}>Class results</Link></div><LoadState error={roster.error} loading={!roster.data} empty={roster.data?.total === 0} /><table className="live-table"><thead><tr><th>Pupil</th><th>Admission no.</th><th>Status</th></tr></thead><tbody>{roster.data?.records.map(s => <tr key={s.id}><td>{s.name}</td><td>{s.admission_number}</td><td>{s.status}</td></tr>)}</tbody></table><Pager page={page} total={roster.data?.total ?? 0} change={setPage} /><p><Link to={`/subjects?class=${record.id}`}>View class subjects and assignments</Link></p></section>
  </AcademicDrawer>
}
