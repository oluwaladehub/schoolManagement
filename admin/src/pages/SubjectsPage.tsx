import { Spinner } from '@/components/ui/spinner'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Plus } from 'lucide-react'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { Button } from '@/components/ui/button'
import { AcademicDrawer, ClassFilter, LoadState, Pager } from '@/components/academics/AcademicUi'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { useAction } from '@/lib/use-action'
import { rpc, type SubjectRecord } from '@/lib/school-api'

export function SubjectsPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected } = useSchool()
  return <SchoolLayout onSignOut={onSignOut} title="Subjects" subtitle="Class curriculum and term-specific teacher assignments"><SubjectRegister key={selected} /></SchoolLayout>
}

function SubjectRegister() {
  const { selected, context } = useSchool(), [params] = useSearchParams()
  const current = selected === context?.state.active_period_id
  const [search, setSearch] = useState(''), [classId, setClass] = useState(params.get('class') ?? ''), [page, setPage] = useState(0)
  const [editing, setEditing] = useState<SubjectRecord | 'new' | null>(null), [assigning, setAssigning] = useState<SubjectRecord | null>(null)
  const query = { p_period: selected, p_class: classId, p_search: search, p_offset: page * 50 }
  const { data, error } = useRpc('subject_register', query, !!selected)
  // Keep an open assignment drawer live without replacing an in-progress form.
  const groups = (context?.classes ?? []).map(c => ({ ...c, subjects: data?.records.filter(s => s.class_id === c.id) ?? [] })).filter(c => c.subjects.length > 0)
  const liveAssignment = data?.records.find(s => s.id === assigning?.id) ?? assigning
  return <>
    <section className="management-panel academic-intro"><div><h2>Subjects organised by class</h2><p>New subjects start in the active term. Once assigned or used for results, their name and class are protected to preserve history.</p></div><Button disabled={!current} onClick={() => setEditing('new')}><Plus size={18} /> Add subject</Button></section>
    {!current && <p className="review-notice">Viewing an earlier term. Subject setup and assignment changes are available in the active term only.</p>}
    {params.get('teacher') && <p className="review-notice">A staff record is selected. Choose “Assignments” beside a subject to assign that teacher.</p>}
    <section className="management-panel"><div className="filter-row academic-filters"><label>Find subject<input type="search" placeholder="Subject name" value={search} onChange={e => { setSearch(e.target.value); setPage(0) }} /></label><ClassFilter value={classId} change={v => { setClass(v); setPage(0) }} /></div><LoadState error={error} loading={!data} empty={data?.total === 0} /><div className="subject-class-groups">{groups.map(group => <section className="subject-class-group" key={group.id} aria-labelledby={`class-${group.id}`}><header className="subject-class-heading"><h3 id={`class-${group.id}`}>{group.name}</h3><span>{group.subjects.length} subjects on this page</span></header><div className="students-table-wrap"><table className="live-table academic-table"><thead><tr><th>Subject</th><th>Assigned teachers</th><th>Actions</th></tr></thead><tbody>{group.subjects.map(s => <tr key={s.id}><td><strong>{s.name}</strong><small>{s.editable ? 'New / unused' : 'Historical name protected'}</small></td><td><div className="academic-tags">{s.teachers.map(t => <span className="academic-tag" key={t.id}>{t.name}{!t.active && ' · inactive / non-teaching'}</span>)}{!s.teachers.length && <span className="academic-muted">Not assigned</span>}</div></td><td><div className="action-row"><Button variant="outline" onClick={() => setAssigning(s)}>{current ? 'Assignments' : 'View assignments'}</Button><Button variant="ghost" disabled={!current || !s.editable} onClick={() => setEditing(s)}>Edit subject</Button></div></td></tr>)}</tbody></table></div></section>)}</div><Pager page={page} total={data?.total ?? 0} change={setPage} /></section>
    {editing && <SubjectEditor record={editing === 'new' ? null : editing} initialClass={classId} close={() => setEditing(null)} />}
    {liveAssignment && <Assignments record={liveAssignment} current={current} initialTeacher={params.get('teacher') ?? ''} close={() => setAssigning(null)} />}
  </>
}

function SubjectEditor({ record, initialClass, close }: { record: SubjectRecord | null; initialClass: string; close: () => void }) {
  const { selected, context } = useSchool(); const action = useAction()
  const [name, setName] = useState(record?.name ?? ''), [classes, setClasses] = useState<string[]>(record ? [record.class_id] : initialClass ? [initialClass] : [])
  const [teachers,setTeachers]=useState<string[]>([]),[teacherSearch,setTeacherSearch]=useState('')
  const staff=useRpc('teacher_register',{p_period:selected,p_status:'active',p_search:teacherSearch,p_offset:0,p_limit:100},!!selected&&!record)
  const choices=staff.data?.records.filter(t=>t.is_teaching_staff)??[]
  const toggle=(values:string[],value:string,set:(next:string[])=>void)=>set(values.includes(value)?values.filter(id=>id!==value):[...values,value])
  return <AcademicDrawer title={record ? 'Edit unused subject' : 'Add subject to classes'} description={record?'Update this unused class subject.':'Choose every class that offers this subject and optionally assign several teachers now.'} close={close} busy={action.busy}><form className="management-form" onSubmit={e => { e.preventDefault(); void action.run(async () => { if (!name.trim()) throw new Error('Subject name is required.'); if(!classes.length)throw new Error('Choose at least one class.'); if(record)await rpc('save_subject_checked',{p_id:record.id,p_class:classes[0],p_name:name.trim(),p_period:selected,p_expected:record.updated_at});else await rpc('save_subjects_for_classes',{p_name:name.trim(),p_classes:classes,p_teachers:teachers,p_period:selected});close() }) }}><fieldset disabled={action.busy}><label>Subject name<input required value={name} onChange={e => setName(e.target.value)} /></label>{record?<ClassFilter required value={classes[0]} change={value=>setClasses([value])}/>:<><h3>Classes</h3><div className="multi-choice-grid">{context?.classes.map(c=><label className="check-label" key={c.id}><input type="checkbox" checked={classes.includes(c.id)} onChange={()=>toggle(classes,c.id,setClasses)}/>{c.name}</label>)}</div><h3>Assign teaching staff <small>Optional</small></h3><label>Find staff<input type="search" value={teacherSearch} onChange={e=>setTeacherSearch(e.target.value)} placeholder="Search name or phone"/></label><LoadState error={staff.error} loading={!staff.data}/><div className="multi-choice-grid">{choices.map(t=><label className="check-label" key={t.id}><input type="checkbox" checked={teachers.includes(t.id)} onChange={()=>toggle(teachers,t.id,setTeachers)}/>{t.name} · {t.title}</label>)}</div></>}<Button type="submit">{action.busy ? <><Spinner aria-hidden="true" /> Saving…</> : record?'Save subject':`Save in ${classes.length} class${classes.length===1?'':'es'}`}</Button></fieldset><p role="status">{action.notice}</p></form></AcademicDrawer>
}

function Assignments({ record, current, initialTeacher, close }: { record: SubjectRecord; current: boolean; initialTeacher: string; close: () => void }) {
  const { selected } = useSchool(), action = useAction()
  const [teachers,setTeachers]=useState<string[]>(initialTeacher?[initialTeacher]:[]),[teacherSearch,setTeacherSearch]=useState(''),[revoking, setRevoking] = useState(''), [reason, setReason] = useState('')
  const staff=useRpc('teacher_register',{p_period:selected,p_status:'active',p_search:teacherSearch,p_offset:0,p_limit:100},current)
  const choices=staff.data?.records.filter(t=>t.is_teaching_staff&&!record.teachers.some(existing=>existing.id===t.id))??[]
  const toggle=(id:string)=>setTeachers(values=>values.includes(id)?values.filter(value=>value!==id):[...values,id])
  return <AcademicDrawer title={`${record.name} · ${record.class_name}`} description="Subject assignments belong to the selected academic term." close={close} busy={action.busy}>
    <h3>Assigned teachers</h3>{!record.teachers.length && <p className="academic-empty">No teacher assigned for this term.</p>}{record.teachers.map(t => <div className="academic-assignment" key={t.id}><div><strong>{t.name}</strong><small>{t.active ? 'Active teaching staff' : 'Inactive or non-teaching · no teaching access'}</small></div>{current && <Button variant="outline" disabled={action.busy} onClick={() => { setRevoking(t.id); setReason('') }}>Revoke assignment</Button>}</div>)}
    {current && revoking && <form className="management-form academic-section" onSubmit={e => { e.preventDefault(); void action.run(async () => { await rpc('revoke_teacher_assignment', { p_teacher: revoking, p_subject: record.id, p_period: selected, p_reason: reason.trim() }); setRevoking(''); setReason(''); return 'Assignment revoked. The audit history is retained.' }) }}><fieldset disabled={action.busy}><h3>Revoke {record.teachers.find(t => t.id === revoking)?.name ?? 'teacher'}’s assignment</h3><label>Reason<input required minLength={5} value={reason} onChange={e => setReason(e.target.value)} /></label><div className="action-row"><Button type="submit">Confirm revocation</Button><Button type="button" variant="outline" onClick={() => setRevoking('')}>Cancel</Button></div></fieldset></form>}
    {current && <form className="management-form academic-section" onSubmit={e => { e.preventDefault(); void action.run(async () => { await rpc('assign_teachers', { p_teachers:teachers, p_subject: record.id, p_period: selected }); setTeachers([]); return `${teachers.length} teacher${teachers.length===1?'':'s'} assigned for this term.` }) }}><h3>Assign multiple teachers</h3><fieldset disabled={action.busy}><label>Find teaching staff<input type="search" value={teacherSearch} onChange={e=>setTeacherSearch(e.target.value)} placeholder="Search name or phone"/></label><LoadState error={staff.error} loading={!staff.data}/><div className="multi-choice-grid">{choices.map(t=><label className="check-label" key={t.id}><input type="checkbox" checked={teachers.includes(t.id)} onChange={()=>toggle(t.id)}/>{t.name} · {t.title}</label>)}</div>{!choices.length&&staff.data&&<p className="academic-muted">Every matching teacher is already assigned.</p>}<Button type="submit" disabled={!teachers.length}>Assign {teachers.length||''} teacher{teachers.length===1?'':'s'}</Button></fieldset></form>}
    <p role="status" className="operation-notice">{action.notice}</p><p className="academic-muted">Revoking access preserves the assignment record and its reason. No student results are removed.</p>
  </AcademicDrawer>
}
