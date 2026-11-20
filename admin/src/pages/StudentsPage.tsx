import { StudentTuitionOverride } from '@/components/StudentTuitionOverride'
import { StudentPayments } from '@/components/StudentPayments'
import { LoadingState } from '@/components/ui/loading-state'
import { Spinner } from '@/components/ui/spinner'
import { Fragment, useState } from 'react'
import { Portrait, PhotoControl } from '@/components/academics/PhotoControl'
import { usePhotos } from '@/lib/use-photos'
import { Link } from 'react-router-dom'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { money, rpc, type StudentRecord, type Payment, type Result, type Charge, type Enrollment, type FeeDecision } from '@/lib/school-api'
import { CorrectionForm } from '@/components/management/Operations'
import { EligibilityForm } from '@/components/management/EligibilityForm'
import { useAction } from '@/lib/use-action'

export function StudentsPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected } = useSchool()
  return <SchoolLayout onSignOut={onSignOut} title="Students by class" subtitle="Shared student records in the school’s Excel column format."><Register key={selected} /></SchoolLayout>
}
function Register() {
  const { selected, context, refresh, revision } = useSchool()
  const [search, setSearch] = useState(''); const [classId, setClass] = useState(''); const [gender, setGender] = useState(''); const [balance, setBalance] = useState(''); const [page, setPage] = useState(0)
  const [opened, setOpened] = useState<StudentRecord | null>(null)
  const [paymentBusy, setPaymentBusy] = useState(false)
  const exportAction = useAction()
  const deleteAction = useAction()
  const { data, error, updated } = useRpc('student_register', { p_period: selected, p_offset: page * 100, p_limit: 100, p_search: search, p_class: classId, p_gender: gender, p_balance: balance }, !!selected)
  const portraits = usePhotos('student', data?.records.map(s => s.id) ?? [])
  const detail = useRpc('student_detail', { p_student: opened?.id ?? '', p_period: selected }, !!opened && !!selected)
  const current = detail.data ?? data?.records.find(s => s.id === opened?.id) ?? opened
  function change(setter: (value: string) => void, value: string) { setter(value); setPage(0) }
  async function exportCsv() {
    const before = await rpc('school_context', {})
    const records: StudentRecord[] = []
    for (let offset = 0; ; offset += 500) {
      const result = await rpc('student_register', { p_period: selected, p_offset: offset, p_limit: 500, p_search: search, p_class: classId, p_gender: gender, p_balance: balance })
      records.push(...result.records)
      if (offset + result.records.length >= result.total) break
      if (result.records.length === 0) throw new Error('Export pagination changed. Please retry.')
    }
    const after = await rpc('school_context', {})
    if (before.state.revision !== after.state.revision) throw new Error('School records changed during export. Please retry for a consistent file.')
    const escape = (value: string | number) => { const text = String(value); return `"${(/^[=+@\-\t\r]/.test(text) ? "'" + text : text).replaceAll('"', '""')}"` }
    const rows = [['Admission number', 'Name', 'Class', 'Gender', 'Age', 'Status', 'Registration required', 'Repeating', 'Jean scholarship', 'Guardian', 'Community', 'Fees paid', 'Outstanding', 'Registration due', 'Old debt', 'Comment'], ...records.map(s => [s.admissionNumber, s.name, s.className, s.gender, s.age, s.status, s.registrationRequired ? 'Yes' : 'No', s.repeating ? 'Yes' : 'No', s.jean ? 'Yes' : 'No', s.guardian ?? '', s.community, s.schoolFeePaid, s.schoolFeeDue, s.registrationDue, s.oldDebt, s.comment])]
    const url = URL.createObjectURL(new Blob(['\ufeff' + rows.map(r => r.map(escape).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a'); link.href = url; link.download = `wesley-students-${selected}.csv`; link.click(); URL.revokeObjectURL(url)
    return `Exported ${records.length} matching records.`
  }
  function deleteStudent(student: StudentRecord) {
    if (!window.confirm(`Permanently delete ${student.name} and all of this student's records? This cannot be undone.`)) return
    void deleteAction.run(async () => { await rpc('delete_student', { p_student: student.id }); setOpened(null); refresh(); return `${student.name} was deleted.` })
  }
  return <>
    <section className="management-panel"><div className="filter-row"><input aria-label="Search student records" placeholder="Name or admission number…" value={search} onChange={e => change(setSearch, e.target.value)} />
      <select aria-label="Class" value={classId} onChange={e => change(setClass, e.target.value)}><option value="">All classes</option>{context?.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      <select aria-label="Gender" value={gender} onChange={e => change(setGender, e.target.value)}><option value="">All genders</option><option>Female</option><option>Male</option></select>
      <select aria-label="Balance" value={balance} onChange={e => change(setBalance, e.target.value)}><option value="">All balances</option><option value="owing">Owing</option><option value="cleared">Cleared</option></select></div>
      <div className="action-row"><p>{data?.total ?? '—'} matching records · {updated ? `Last fetched ${updated.toLocaleTimeString()}` : <Spinner aria-label="Fetching records" />}</p><Button variant="outline" disabled={exportAction.busy || !data?.total} onClick={() => void exportAction.run(exportCsv)}>{exportAction.busy ? <><Spinner aria-hidden="true" /> Exporting…</> : 'Export all matching records (CSV)'}</Button></div><p role="status">{exportAction.notice}</p>
      {error && <p className="students-error" role="alert">Refresh failed: {error} <Button onClick={refresh}>Retry</Button></p>}
      {data && data.records.length === 0 && <p>No matching students. Secretary additions will appear here automatically.</p>}
      {!data && !error && <LoadingState variant="table" label="Loading students" />}<div className="students-table-wrap"><table className="live-table student-register-table"><thead><tr>{['Student', 'Class', 'Gender / age', 'Status', 'Markers', 'Guardian', 'Community', 'Fees paid', 'Outstanding'].map(h => <th key={h}>{h}</th>)}</tr></thead><tbody>{data?.records.map((s, index, records) => <Fragment key={s.id}>{(index === 0 || records[index - 1].classId !== s.classId) && <tr className="student-class-divider"><th colSpan={9} scope="rowgroup">{s.className}</th></tr>}<tr className={`student-record-row ${s.status === 'left' ? 'left-row' : s.parentDue > 0 ? 'owing-row' : ''}`} tabIndex={0} role="button" aria-label={`View ${s.name}`} onClick={() => setOpened(s)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setOpened(s) } }}>
        <td><div className="student-identity-cell"><Portrait url={portraits.photos.find(p => p.id === s.id)?.url} name={s.name} /><span><strong title={s.name}>{s.name}</strong><small>{s.admissionNumber}</small></span></div></td><td><span className="class-pill">{s.className}</span></td><td>{s.gender} · {s.age}</td><td><span className={`status-pill ${s.status}`}>{s.status}</span></td><td><StudentMarkers student={s} /></td><td><GuardianContact student={s} /></td><td>{s.community}</td><td><strong>{money(s.schoolFeePaid)}</strong></td><td><strong className={s.parentDue > 0 ? 'amount-due' : 'amount-clear'}>{money(s.schoolFeeDue)}</strong>{s.parentDue === 0 && <small className="cleared-label">Cleared</small>}{s.registrationDue > 0 && <small className="registration-debt">Registration {money(s.registrationDue)}</small>}{s.oldDebt > 0 && <small className="old-debt">Old debt {money(s.oldDebt)}</small>}</td>
      </tr></Fragment>)}</tbody></table></div><Pagination page={page} size={100} total={data?.total ?? 0} change={setPage} />
      {portraits.error && <p role="alert" className="students-error">Pictures could not load: {portraits.error}</p>}
      <small>Registration columns are lifetime amounts as of the viewed term. Fees paid applies to charges from the viewed term. Old debt includes prior unpaid registration—do not add it again.</small>
    </section>
    <Sheet open={!!current} onOpenChange={open => { if (!open && !paymentBusy) setOpened(null) }}><SheetContent showCloseButton={!paymentBusy} className="student-details-sheet sm:max-w-2xl">{current && <><SheetHeader><SheetTitle>{current.name}</SheetTitle><SheetDescription>{current.admissionNumber} · {current.className} · {current.status}</SheetDescription></SheetHeader><div className="student-details-scroll"><PhotoControl key={current.id} kind="student" id={current.id} name={current.name} /><StudentMarkers student={current} /><div className="student-details-grid"><div><small>School age</small><strong>{current.age}</strong></div><div><small>Community</small><strong>{current.community}</strong></div><div><small>School fees outstanding (tuition + RC)</small><strong>{money(current.schoolFeeDue)}</strong></div><div><small>Old debt</small><strong>{money(current.oldDebt)}</strong></div></div><section className="student-detail-section"><h2>Guardian</h2><p>{current.guardian || 'Not recorded'}</p>{current.guardianPhones.map(p => <p key={p}>{p}</p>)}<p>{current.comment}</p><Link to={`/manage/accounts?student=${current.id}`}>Manage student login</Link></section><StudentTuitionOverride key={`tuition-${current.id}`} studentId={current.id} period={selected} revision={revision} saved={refresh} disabled={paymentBusy} readOnly={selected !== context?.state.active_period_id} onBusyChange={setPaymentBusy} /><StudentPayments disabled={paymentBusy} key={`payment-${current.id}`} studentId={current.id} period={selected} revision={revision} saved={refresh} readOnly={selected !== context?.state.active_period_id} onBusyChange={setPaymentBusy} /><History key={current.id} student={current.id} /><section className="student-detail-section danger-zone"><h2>Delete student</h2><p>Deletes the student, enrolments, results, charges, payments and login. A guardian shared by another child is kept.</p><Button variant="destructive" disabled={deleteAction.busy || paymentBusy} onClick={() => deleteStudent(current)}>{deleteAction.busy ? <><Spinner aria-hidden="true" /> Deleting…</> : 'Delete student permanently'}</Button><p role="status">{deleteAction.notice}</p></section></div></>}</SheetContent></Sheet>
  </>
}
function StudentMarkers({ student }: { student: StudentRecord }) { return <div className="student-markers">{student.registrationRequired && <span className="student-marker registration">New Student</span>}{student.reportCardRequired && <span className="student-marker registration">Report card</span>}{student.repeating && <span className="student-marker repeating">Repeating</span>}{student.jean && <span className="student-marker jean">Jean</span>}{!student.registrationRequired && !student.reportCardRequired && !student.repeating && !student.jean && <span className="muted">—</span>}</div> }
function GuardianContact({ student }: { student: StudentRecord }) { return student.guardian ? <span className="guardian-table-contact"><strong>{student.guardian}</strong>{student.guardianPhones.length > 0 && <small>{student.guardianPhones.join(', ')}</small>}</span> : <span className="muted">Not recorded</span> }
export function Pagination({ page, size, total, change }: { page: number; size: number; total: number; change: (page: number) => void }) {
  return <div className="pagination"><Button variant="outline" disabled={!page} onClick={() => change(page - 1)}>Previous</Button><span>Page {page + 1} · {total} records</span><Button variant="outline" disabled={(page + 1) * size >= total} onClick={() => change(page + 1)}>Next</Button></div>
}
function StudentFeeRule({ billing }: { billing: FeeDecision | null }) {
  const { context } = useSchool()
  if (!billing) return <p>No approved bill for this term yet.</p>
  const eligible = billing.eligible ?? Boolean(context?.classes.find(c => c.id === billing.enrollment.class_id)?.sponsorship_eligible && !billing.enrollment.repeating)
  const percentage = Object.values(billing.weights).reduce((sum, weight) => sum + Number(weight), 0)
  const rule = !eligible ? 'Full tuition: class or repeater restriction.' : billing.enrollment.jean ? 'Jean scholarship: eligible student owes no tuition.' : percentage === 0 ? 'Full tuition: no eligible community scholarship.' : billing.enrollment.parent_override !== null ? 'Admin-approved individual parent contribution.' : billing.model === 'B' ? 'Model B: fixed parent contribution for this class.' : `Model A: ${percentage}% community scholarship rule applied to gross tuition.`
  return <div className="review-notice"><strong>Approved student fee calculation</strong><p>Gross tuition: {money(billing.allocation.gross)}<br />Student/parent tuition: {money(billing.allocation.parent)}</p><p>{rule}</p><p>Registration, graduation charges and old debt remain separate. This is the original approved calculation; later audited corrections appear under charges.</p></div>
}

function History({ student }: { student: string }) {
  const [kind, setKind] = useState<'payments' | 'results' | 'charges' | 'enrollments'>('payments')
  const [page, setPage] = useState(0)
  const { data, error } = useRpc('student_history', { p_student: student, p_kind: kind, p_offset: page * 50, p_limit: 50 })
  return <section className="student-detail-section"><EligibilityForm student={student} /><h2>Student history</h2><div className="action-row">{(['payments', 'results', 'charges', 'enrollments'] as const).map(tab => <Button key={tab} variant={kind === tab ? 'default' : 'outline'} onClick={() => { setKind(tab); setPage(0) }}>{tab}</Button>)}</div><p>Current and previous terms. Payments show each allocation and its original charge term.</p>{error && <p className="students-error">{error}</p>}{!data && !error && <LoadingState variant="table" label="Loading student history" />}{data?.records.length === 0 && <p>No {kind} recorded.</p>}
    {kind === 'payments' && (data?.records as Payment[] | undefined)?.map(r => <article className="history-entry" key={r.id}><strong>{money(r.amount)} · {r.category} · {r.status}</strong><p>Student/parent payment · {r.date}</p><p>Receipt: {r.session} / {r.term}<br />Allocated to: {r.sourcePeriod}</p><small>Receipt {r.receiptId}</small><p>{r.memo}</p>{r.status !== 'reversed' && <CorrectionForm receipt={r.receiptId} />}</article>)}
    {kind === 'results' && data?.summaries?.map(s => <p className="review-notice" key={`${s.session}-${s.term}`}>{s.session} / Term {s.term}: average {s.average}% across all {s.subjects} recorded subjects (including drafts).</p>)}
    {kind === 'results' && (data?.records as Result[] | undefined)?.map(r => <article className="history-entry" key={r.id}><strong>{r.subject} · {r.total}%</strong><p>{r.session} / {r.term} · {r.className}</p><p>CA {r.caScore}/40 · Exam {r.examScore}/60 · {r.published ? 'Published' : 'Draft'}</p></article>)}
    {kind === 'charges' && (data?.records as Charge[] | undefined)?.map(r => <article className="history-entry" key={r.id}><strong>{r.category} · Student fee</strong><p>{r.session} / {r.term} · Original {money(r.amount)} · Outstanding {money(r.outstanding)}</p>{r.adjustments.map(a => <p key={a.id}>Adjustment {money(a.delta)}: {a.reason}</p>)}<CorrectionForm charge={r.id} /></article>)}
    {kind === 'enrollments' && (data?.records as Enrollment[] | undefined)?.map(r => <article className="history-entry" key={r.period_id}><strong>{r.session} / Term {r.term} · {r.className}</strong><p>Age {r.age} · {r.community} · {r.status} {r.repeating ? '· Repeating' : ''} {r.jean ? '· Jean' : ''}</p><StudentFeeRule billing={r.billing} /></article>)}
    <Pagination page={page} size={50} total={data?.total ?? 0} change={setPage} />
  </section>
}
