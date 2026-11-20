import { Spinner } from '@/components/ui/spinner'
import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { ClipboardCheck } from 'lucide-react'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { Button } from '@/components/ui/button'
import { AcademicDrawer, ClassFilter, LoadState, Pager } from '@/components/academics/AcademicUi'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { useAction } from '@/lib/use-action'
import { periodLabel, rpc, type Result, type ResultSlot, type ResultSummary } from '@/lib/school-api'
import { grade, resultScores } from '../../../shared/academics'

export function ResultsPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected } = useSchool()
  return <SchoolLayout onSignOut={onSignOut} title="Results" subtitle="Term results, publication and student academic history"><ResultRegister key={selected} /></SchoolLayout>
}

function ResultRegister() {
  const { selected } = useSchool(), [params] = useSearchParams()
  const [search, setSearch] = useState(''), [classId, setClass] = useState(params.get('class') ?? ''), [status, setStatus] = useState(''), [page, setPage] = useState(0)
  const [student, setStudent] = useState<ResultSummary | null>(null)
  const { data, error } = useRpc('result_register', { p_period: selected, p_class: classId, p_search: search, p_status: status, p_offset: page * 50 }, !!selected)
  return <>
    <section className="management-panel academic-intro"><div><span className="academic-eyebrow"><ClipboardCheck size={18} /> Academic records</span><h2>Every score has a term and a history</h2><p>CA is marked out of 40 and exams out of 60. Save drafts while reviewing, then publish the subject result. Missing scores are never recorded as zero.</p></div><div className="academic-grade-key">A 80–100 · B 60–79<br />C 50–59 · D 40–49 · E 0–39</div></section>
    <section className="management-panel"><div className="filter-row academic-filters"><label>Find student<input type="search" placeholder="Name or admission number" value={search} onChange={e => { setSearch(e.target.value); setPage(0) }} /></label><ClassFilter value={classId} change={v => { setClass(v); setPage(0) }} /><label>Result status<select value={status} onChange={e => { setStatus(e.target.value); setPage(0) }}><option value="">All enrolled students</option><option value="missing">Missing subject scores</option><option value="draft">Has unpublished drafts</option><option value="published">Complete & published</option></select></label></div><LoadState error={error} loading={!data} empty={data?.total === 0} />
      <div className="students-table-wrap"><table className="live-table academic-table"><thead><tr><th>Student</th><th>Class</th><th>Scores entered</th><th>Published</th><th>Average / grade</th><th>Completion</th></tr></thead><tbody>{data?.records.map(s => <tr key={s.id}><td><button className="academic-name" onClick={() => setStudent(s)}>{s.name}</button><small>{s.admission_number}{s.status !== 'active' ? ` · ${s.status}` : ''}</small></td><td>{s.class_name}</td><td>{s.entered}<small>{s.expected} curriculum subjects</small></td><td>{s.published}</td><td>{s.average === null ? '—' : `${s.average.toFixed(2)}% · ${grade(s.average)}`}</td><td><span className={`academic-tag ${s.expected > 0 && s.missing === 0 && s.entered === s.published ? 'is-positive' : ''}`}>{!s.expected ? 'No curriculum set' : s.missing ? `${s.missing} missing` : s.entered > s.published ? 'Drafts to review' : 'Complete & published'}</span></td></tr>)}</tbody></table></div>
      <Pager page={page} total={data?.total ?? 0} change={setPage} /><p className="academic-muted">Average includes recorded drafts and published scores, not missing subjects. A partial average is not a class rank. Click a student to enter scores or browse previous terms.</p>
    </section>
    {student && <StudentResults student={student} close={() => setStudent(null)} />}
  </>
}

function StudentResults({ student, close }: { student: ResultSummary; close: () => void }) {
  const { selected, context } = useSchool()
  const [tab, setTab] = useState<'term' | 'history'>('term'), [page, setPage] = useState(0), [historyPage, setHistoryPage] = useState(0)
  const [editing, setEditing] = useState<ResultSlot | null>(null)
  const sheet = useRpc('result_sheet', { p_student: student.id, p_period: selected, p_offset: page * 50 }, tab === 'term')
  const history = useRpc('student_history', { p_student: student.id, p_kind: 'results', p_offset: historyPage * 50, p_limit: 50 }, tab === 'history')
  const period = context?.periods.find(p => p.id === selected)
  return <AcademicDrawer title={student.name} description={`${student.admission_number} · ${student.class_name} · ${period ? periodLabel(period) : ''}`} close={close}>
    <div className="action-row academic-tabs"><Button variant={tab === 'term' ? 'default' : 'outline'} onClick={() => { setTab('term'); setEditing(null) }}>Selected term</Button><Button variant={tab === 'history' ? 'default' : 'outline'} onClick={() => { setTab('history'); setEditing(null) }}>Previous results & history</Button></div>
    {tab === 'term' ? <>
      {selected !== context?.state.active_period_id && <p className="review-notice">This term is closed. Corrections are admin-only and require an explanation. Original values remain in the audit history.</p>}
      {editing && <ScoreEditor key={`${editing.subject_id}:${editing.updated_at}`} studentId={student.id} record={editing} close={() => setEditing(null)} />}
      <LoadState error={sheet.error} loading={!sheet.data} empty={sheet.data?.total === 0} />
      {sheet.data?.total === 0 && <p>Add subjects for this class from the Subjects page before entering results.</p>}
      <div className="academic-scroll"><table className="live-table academic-table"><thead><tr><th>Subject</th><th>CA / 40</th><th>Exam / 60</th><th>Total</th><th>Status</th><th>Action</th></tr></thead><tbody>{sheet.data?.records.map(r => <tr key={r.subject_id}><td>{r.subject}</td><td>{r.ca_score ?? '—'}</td><td>{r.exam_score ?? '—'}</td><td>{r.total === null ? '—' : `${r.total} · ${grade(r.total)}`}</td><td>{r.id ? r.published ? 'Published' : 'Draft' : 'Not entered'}</td><td><Button variant="outline" onClick={() => setEditing(r)}>{r.id ? 'Review / edit' : 'Enter scores'}</Button></td></tr>)}</tbody></table></div><Pager page={page} total={sheet.data?.total ?? 0} change={setPage} />
    </> : <><LoadState error={history.error} loading={!history.data} empty={history.data?.total === 0} /><div className="academic-scroll"><table className="live-table academic-table"><thead><tr><th>Term / class</th><th>Subject</th><th>CA</th><th>Exam</th><th>Total / grade</th><th>Status</th></tr></thead><tbody>{(history.data?.records as Result[] | undefined)?.map(r => <tr key={r.id}><td>{r.session} · {r.term}<small>{r.className}</small></td><td>{r.subject}</td><td>{r.caScore}</td><td>{r.examScore}</td><td>{r.total} · {grade(r.total)}</td><td>{r.published ? 'Published' : 'Draft'}</td></tr>)}</tbody></table></div><Pager page={historyPage} total={history.data?.total ?? 0} change={setHistoryPage} /><p className="academic-muted">History includes the selected term. To correct a historical score, select its period in the top bar and reopen this student.</p></>}
  </AcademicDrawer>
}

function ScoreEditor({ studentId, record, close }: { studentId: string; record: ResultSlot; close: () => void }) {
  const { selected, context } = useSchool(), action = useAction()
  const historical = selected !== context?.state.active_period_id
  const [ca, setCa] = useState(record.ca_score?.toString() ?? ''), [exam, setExam] = useState(record.exam_score?.toString() ?? '')
  const [published, setPublished] = useState(record.published ?? false), [reason, setReason] = useState('')
  let preview: number | null = null
  try { preview = resultScores(ca, exam).total } catch { /* Incomplete input must not become a zero. */ }
  return <form className="management-form academic-score-editor" onSubmit={e => { e.preventDefault(); void action.run(async () => {
    const scores = resultScores(ca, exam)
    if (historical && reason.trim().length < 5) throw new Error('Explain the historical correction in at least five characters.')
    await rpc('save_result_checked', { p_student: studentId, p_period: selected, p_subject: record.subject_id, p_ca: scores.ca, p_exam: scores.exam, p_published: published, p_reason: reason.trim() || null, p_expected: record.updated_at }); close()
  }) }}><h3>{record.id ? 'Review' : 'Enter'} · {record.subject}</h3><fieldset disabled={action.busy}><div className="academic-score-fields"><label>CA / 40<input type="number" required min={0} max={40} step={1} value={ca} onChange={e => setCa(e.target.value)} /></label><label>Exam / 60<input type="number" required min={0} max={60} step={1} value={exam} onChange={e => setExam(e.target.value)} /></label><div className="academic-score-total"><small>Total / grade</small><strong>{preview === null ? '—' : `${preview} · ${grade(preview)}`}</strong></div></div><label className="check-label"><input type="checkbox" checked={published} onChange={e => setPublished(e.target.checked)} /> Publish this subject result</label><p className="academic-muted">Uncheck to keep it as a draft. Published results are visible through the student's authorized access.</p><label>{historical ? 'Correction reason (required)' : 'Review note (optional)'}<input required={historical} minLength={historical ? 5 : undefined} value={reason} onChange={e => setReason(e.target.value)} /></label><div className="action-row"><Button type="submit">{action.busy ? <><Spinner aria-hidden="true" /> Saving…</> : published ? 'Save published result' : 'Save draft'}</Button><Button type="button" variant="outline" onClick={close}>Cancel</Button></div></fieldset><p role="status">{action.notice}</p></form>
}
