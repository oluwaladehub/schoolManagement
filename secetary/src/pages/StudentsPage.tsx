import { Fragment, useEffect, useMemo, useState } from 'react'
import { Icon } from '../components/Icons'
import { client, message, money, schoolRpc, type StudentFeePreview, type StudentRecord } from '../lib/school-api'
import { loadPhotos, photoAccept, uploadPhoto, validatePhoto, type Photo } from '../../../shared/photos'
import type { WorkspaceProps } from '../types'

type Form = { id: string; admission: string; name: string; gender: 'Female' | 'Male'; age: string; classId: string; communityId: string; status: 'active' | 'left' | 'graduated'; comment: string; registrationDue: boolean; reportCardDue: boolean; repeating: boolean; jean: boolean; openingDebt: string; guardianId: string; guardian: string; phones: string; guardianEmail: string }
type GuardianOption = { id: string; name: string; phone_numbers: string[]; email: string | null }
const blank = (classId = '', communityId = ''): Form => ({ id: '', admission: '', name: '', gender: 'Female', age: '', classId, communityId, status: 'active', comment: '', registrationDue: false, reportCardDue: false, repeating: false, jean: false, openingDebt: '', guardianId: '', guardian: '', phones: '', guardianEmail: '' })

export function StudentsPage({ context, revision, refresh }: WorkspaceProps) {
  const [search, setSearch] = useState(''), [classId, setClassId] = useState(''), [gender, setGender] = useState(''), [balance, setBalance] = useState('')
  const [page, setPage] = useState(0), [records, setRecords] = useState<StudentRecord[]>([]), [total, setTotal] = useState(0)
  const [loadedKey, setLoadedKey] = useState(''), [error, setError] = useState(''), [editor, setEditor] = useState<Form | null>(null), [editorLoading, setEditorLoading] = useState(false)
  const queryKey = JSON.stringify([search, classId, gender, balance, page])
  useEffect(() => {
    let alive = true
    void schoolRpc('student_register', { p_period: context.state.active_period_id, p_search: search, p_class: classId, p_gender: gender, p_balance: balance, p_offset: page * 50, p_limit: 50 }).then(data => {
      if (alive) { setRecords(data.records); setTotal(data.total); setError(''); setLoadedKey(queryKey) }
    }).catch(error => { if (alive) { setError(message(error)); setLoadedKey(queryKey) } })
    return () => { alive = false }
  }, [context.state.active_period_id, queryKey, revision, search, classId, gender, balance, page])
  const photoState = usePhotos(records.map(record => record.id), revision)
  const visibleActive = records.filter(record => record.status === 'active').length
  const visibleOwing = records.filter(record => record.parentDue > 0).length
  async function editStudent(student: StudentRecord) {
    setEditorLoading(true); setError('')
    try {
      const [{ data: row, error: rowError }, { data: enrollment, error: enrollmentError }] = await Promise.all([
        client().from('students').select('guardian_id,registration_due_marked,report_card_due_marked').eq('id', student.id).single(),
        client().from('student_enrollments').select('jean,repeating').eq('student_id', student.id).eq('period_id', context.state.active_period_id).single(),
      ])
      if (rowError) throw rowError
      if (enrollmentError) throw enrollmentError
      let guardianEmail = ''
      if (row.guardian_id) { const result = await client().from('guardians').select('email').eq('id', row.guardian_id).single(); if (result.error) throw result.error; guardianEmail = result.data.email ?? '' }
      setEditor({ id: student.id, admission: student.admissionNumber, name: student.name, gender: student.gender as 'Female' | 'Male', age: String(student.age), classId: student.classId, communityId: context.communities.find(item => item.name === student.community)?.id ?? '', status: student.status, comment: student.comment, registrationDue: Boolean(row.registration_due_marked), reportCardDue: Boolean(row.report_card_due_marked), repeating: Boolean(enrollment.repeating), jean: Boolean(enrollment.jean), openingDebt: String(student.oldDebt || ''), guardianId: row.guardian_id ?? '', guardian: student.guardian ?? '', phones: student.guardianPhones.join(', '), guardianEmail })
    } catch (error) { setError(`Could not open student: ${message(error)}`) } finally { setEditorLoading(false) }
  }
  return <div className="students-page"><section className="page-heading"><div><span className="page-eyebrow">Student management</span><h1>Student records</h1><p>Add admissions and keep current pupil, guardian and picture details up to date.</p></div><button className="primary-button" onClick={() => setEditor(blank(context.classes[0]?.id, context.communities[0]?.id))}><Icon name="plus" /> Add student</button></section>
    <section className="student-summary"><div><span><Icon name="students" /></span><small>Matching records</small><strong>{total}</strong></div><div><span className="green"><Icon name="user" /></span><small>Active on this page</small><strong>{visibleActive}</strong></div><div><span className="red"><Icon name="warning" /></span><small>Owing on this page</small><strong>{visibleOwing}</strong></div></section>
    <section className="register-panel"><div className="student-toolbar"><label className="search-box"><Icon name="search" /><input aria-label="Search students" type="search" placeholder="Search name or admission number" value={search} onChange={event => { setSearch(event.target.value); setPage(0) }} /></label><div className="student-filters"><select aria-label="Filter by class" value={classId} onChange={event => { setClassId(event.target.value); setPage(0) }}><option value="">All classes</option>{context.classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select><select aria-label="Filter by gender" value={gender} onChange={event => { setGender(event.target.value); setPage(0) }}><option value="">All genders</option><option>Female</option><option>Male</option></select><select aria-label="Filter by balance" value={balance} onChange={event => { setBalance(event.target.value); setPage(0) }}><option value="">All balances</option><option value="owing">Owing</option><option value="cleared">Cleared</option></select><button className="icon-button refresh-button" aria-label="Refresh students" onClick={refresh}><Icon name="refresh" /></button></div></div>
      {error && <p className="inline-error" role="alert">{error}</p>}{photoState.error && <p className="inline-error" role="alert">Pictures could not load: {photoState.error}</p>}
      {loadedKey !== queryKey ? <div className="table-loading">Loading student records…</div> : records.length ? <><div className="table-scroll"><table className="students-table student-register-table"><thead><tr><th>Student</th><th>Class</th><th>Gender / age</th><th>Status</th><th>Markers</th><th>Guardian</th><th>Community</th><th>Fees paid</th><th>Outstanding</th><th aria-label="Actions" /></tr></thead><tbody>{records.map((student, index) => { const photo = photoState.photos.find(item => item.id === student.id); return <Fragment key={student.id}>{(index === 0 || records[index - 1].classId !== student.classId) && <tr className="student-class-divider"><th colSpan={10} scope="rowgroup">{student.className}</th></tr>}<tr className={student.status === 'left' ? 'left-row' : student.parentDue > 0 ? 'owing-row' : ''}><td><button className="student-identity" onClick={() => void editStudent(student)}><Portrait photo={photo} name={student.name} /><span><strong>{student.name}</strong><small>{student.admissionNumber}</small></span></button></td><td><span className="class-pill">{student.className}</span></td><td>{student.gender} · {student.age}</td><td><span className={`status-pill ${student.status}`}>{student.status}</span></td><td><StudentMarkers student={student} /></td><td><GuardianContact student={student} /></td><td>{student.community}</td><td><PaymentCell student={student} saved={refresh} /></td><td><strong className={student.parentDue > 0 ? 'amount-due' : 'amount-clear'}>{money(student.parentDue)}</strong>{student.parentDue === 0 && <small className="cleared-label">Cleared</small>}{student.registrationDue > 0 && <small className="registration-debt">Registration {money(student.registrationDue)}</small>}{student.reportCardDue > 0 && <small className="registration-debt">Report card {money(student.reportCardDue)}</small>}{student.oldDebt > 0 && <small className="old-debt">Old debt {money(student.oldDebt)}</small>}</td><td><button className="icon-button edit-button" aria-label={`Edit ${student.name}`} onClick={() => void editStudent(student)}><Icon name="edit" /></button></td></tr></Fragment>})}</tbody></table></div><div className="pagination"><span>Showing {page * 50 + 1}–{Math.min((page + 1) * 50, total)} of {total}</span><div><button disabled={!page} onClick={() => setPage(value => value - 1)}>Previous</button><strong>{page + 1}</strong><button disabled={(page + 1) * 50 >= total} onClick={() => setPage(value => value + 1)}>Next</button></div></div></> : <div className="empty-state"><span><Icon name="students" size={28} /></span><h2>No students found</h2><p>Change the filters or add a new student.</p></div>}
    </section>
    {(editor || editorLoading) && <StudentEditor key={editor?.id || (editorLoading ? 'loading' : 'new')} form={editor} loading={editorLoading} context={context} photo={editor ? photoState.photos.find(item => item.id === editor.id) : undefined} close={() => setEditor(null)} saved={refresh} />}
  </div>
}

function Portrait({ photo, name }: { photo?: Photo; name: string }) { return photo?.url ? <img className="student-avatar" src={photo.url} alt={`${name}'s picture`} /> : <span className="student-avatar empty"><Icon name="camera" /></span> }
function StudentMarkers({ student }: { student: StudentRecord }) { return <div className="student-markers">{student.registrationRequired && <span className="student-marker registration">New Student</span>}{student.reportCardRequired && <span className="student-marker registration">Report card</span>}{student.repeating && <span className="student-marker repeating">Repeating</span>}{student.jean && <span className="student-marker jean">Jean</span>}{!student.registrationRequired && !student.reportCardRequired && !student.repeating && !student.jean && <span className="muted">—</span>}</div> }
function GuardianContact({ student }: { student: StudentRecord }) { return student.guardian ? <span className="guardian-table-contact"><strong>{student.guardian}</strong>{student.guardianPhones.length > 0 && <small>{student.guardianPhones.join(', ')}</small>}</span> : <span className="muted">Not recorded</span> }
function PaymentCell({ student, saved }: { student: StudentRecord; saved: () => void }) {
  const [amount, setAmount] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('')
  const [category, setCategory] = useState<'all' | 'registration' | 'report_card'>('all')
  const paymentLimit = category === 'report_card' ? student.reportCardDue : category === 'registration' ? student.registrationDue : student.parentDue
  const paid = student.registrationPaid + student.feePaid
  async function submit(event: React.FormEvent) {
    event.preventDefault(); const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0 || value > paymentLimit) { setError(`Enter an amount up to ${money(paymentLimit)}.`); return }
    setBusy(true); setError('')
    try { await schoolRpc('record_payment', { p_request: crypto.randomUUID(), p_payer: 'parent', p_category: category === 'all' ? null : category, p_student: student.id, p_sponsor: null, p_amount: amount, p_date: paymentDate(), p_memo: 'Recorded from secretary student register' }); setAmount(''); saved() }
    catch (error) { setError(message(error)) }
    finally { setBusy(false) }
  }
  return <div className="payment-cell"><strong>{money(paid)}</strong>{student.parentDue > 0 && <form onSubmit={submit}><select aria-label="Payment applies to" value={category} onChange={e => { setCategory(e.target.value as typeof category); setAmount('') }}><option value="all">General payment</option><option value="registration">Registration only</option><option value="report_card">Report card only</option></select><input aria-label={`Payment amount for ${student.name}`} type="number" min="0.01" max={paymentLimit} step="0.01" placeholder="Amount" value={amount} onChange={event => setAmount(event.target.value)} /><button disabled={busy || !amount}>{busy ? 'Saving…' : 'Record'}</button></form>}{error && <small className="payment-error">{error}</small>}</div>
}
function paymentDate() { const date = new Date(); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}` }

function usePhotos(ids: string[], revision: number) {
  const key = ids.join(','), [snapshot, setSnapshot] = useState<{ key: string; photos: Photo[]; error: string }>({ key: '', photos: [], error: '' })
  useEffect(() => { let alive = true; void loadPhotos(client(), 'student', key ? key.split(',') : []).then(photos => { if (alive) setSnapshot({ key, photos, error: '' }) }).catch(error => { if (alive) setSnapshot({ key, photos: [], error: message(error) }) }); return () => { alive = false } }, [key, revision])
  return snapshot.key === key ? snapshot : { key, photos: [], error: '' }
}

function StudentEditor({ form: initial, loading, context, photo, close, saved }: { form: Form | null; loading: boolean; context: WorkspaceProps['context']; photo?: Photo; close: () => void; saved: () => void }) {
  const [form, setForm] = useState<Form | null>(initial), [file, setFile] = useState<File | null>(null), [busy, setBusy] = useState(false), [notice, setNotice] = useState(''), [savedId, setSavedId] = useState('')
  const [feePreview, setFeePreview] = useState<StudentFeePreview | null>(null), [feePreviewError, setFeePreviewError] = useState('')
  const [guardianChoice, setGuardianChoice] = useState(initial?.guardianId || (initial?.guardian ? 'new' : 'none'))
  const [guardianSearch, setGuardianSearch] = useState(''), [guardianOptions, setGuardianOptions] = useState<GuardianOption[]>([]), [guardianError, setGuardianError] = useState('')
  const initials = useMemo(() => form?.name.split(/\s+/).map(part => part[0]).slice(0, 2).join('').toUpperCase() || '', [form?.name])
  useEffect(() => {
    let alive = true
    const load = async () => {
      let query = client().from('guardians').select('id,name,phone_numbers,email').order('name').limit(50)
      if (guardianSearch.trim()) query = query.ilike('name', `%${guardianSearch.trim()}%`)
      const { data, error } = await query
      if (!alive) return
      if (error) { setGuardianError(message(error)); return }
      setGuardianOptions((data ?? []) as GuardianOption[]); setGuardianError('')
    }
    void load()
    return () => { alive = false }
  }, [guardianSearch])
  useEffect(() => {
    let alive = true
    if (!form?.classId || !form.communityId) return () => { alive = false }
    void schoolRpc('student_fee_preview', { p_class: form.classId, p_community: form.communityId, p_repeating: form.repeating, p_jean: form.jean })
      .then(preview => { if (alive) { setFeePreview(preview); setFeePreviewError('') } })
      .catch(error => { if (alive) { setFeePreview(null); setFeePreviewError(message(error)) } })
    return () => { alive = false }
  }, [form?.classId, form?.communityId, form?.repeating, form?.jean])
  if (loading || !form) return <div className="modal-backdrop"><section className="student-modal loading-modal" role="dialog" aria-modal="true"><p>Opening student record…</p></section></div>
  const record = form
  const update = <K extends keyof Form>(key: K, value: Form[K]) => setForm(current => current ? { ...current, [key]: value } : current)
  const chooseGuardian = (choice: string) => {
    setGuardianChoice(choice)
    if (choice === 'none') setForm(current => current ? { ...current, guardianId: '', guardian: '', phones: '', guardianEmail: '' } : current)
    else if (choice === 'new') setForm(current => current ? { ...current, guardianId: '', guardian: '', phones: '', guardianEmail: '' } : current)
    else {
      const guardian = guardianOptions.find(item => item.id === choice)
      if (guardian) setForm(current => current ? { ...current, guardianId: guardian.id, guardian: guardian.name, phones: guardian.phone_numbers.join(', '), guardianEmail: guardian.email ?? '' } : current)
    }
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault(); if (busy) return; setBusy(true); setNotice('')
    try {
      let studentId = savedId
      if (!studentId) {
        let guardianId: string | null = null
        if (guardianChoice !== 'none' && record.guardian.trim()) guardianId = await schoolRpc('save_guardian', { p_id: guardianChoice === 'new' ? null : record.guardianId || null, p_name: record.guardian.trim(), p_phones: record.phones.split(',').map(item => item.trim()).filter(Boolean), p_email: record.guardianEmail.trim() || null })
        const studentRecord = { name: record.name.trim(), gender: record.gender, age: Number(record.age), class_id: record.classId, community_id: record.communityId, guardian_id: guardianId, status: record.status, comment: record.comment.trim(), registration_due: record.registrationDue, report_card_due: record.reportCardDue, repeating: record.repeating, jean: record.jean }
        studentId = record.id
          ? await schoolRpc('save_student', { p_id: record.id, p_record: studentRecord })
          : await schoolRpc('save_student_auto_with_opening_debt', { p_record: studentRecord, p_opening_debt: record.openingDebt || '0' })
      }
      if (file) {
        try { await uploadPhoto(client(), 'student', studentId, file, record.id ? photo?.path ?? null : null) }
        catch (error) { setSavedId(studentId); setNotice(`Student saved, but the picture was not: ${message(error)}`); saved(); return }
      }
      saved(); close()
    } catch (error) { setNotice(message(error)) } finally { setBusy(false) }
  }
  async function removeStudent() {
    if (!record.id || busy || !window.confirm(`Permanently delete ${record.name} and all of this student's records? This cannot be undone.`)) return
    setBusy(true); setNotice('')
    try { await schoolRpc('delete_student', { p_student: record.id }); saved(); close() }
    catch (error) { setNotice(message(error)) }
    finally { setBusy(false) }
  }
  return <div className="modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget && !busy) close() }}><section className="student-modal" role="dialog" aria-modal="true" aria-labelledby="student-editor-title"><header><div><span className="page-eyebrow">{record.id ? 'Update record' : 'New admission'}</span><h2 id="student-editor-title">{record.id ? record.name : 'Add a student'}</h2></div><button className="icon-button" aria-label="Close" disabled={busy} onClick={close}><Icon name="close" /></button></header><form onSubmit={submit}><fieldset disabled={busy || Boolean(savedId)}>
    <div className="photo-field"><label className="editor-avatar">{photo?.url ? <img src={photo.url} alt={`${record.name}'s current picture`} /> : initials || <Icon name="camera" />}</label><div><strong>Student picture <small>Optional</small></strong><p>JPEG, PNG or WebP, up to 5 MB.</p><label className="file-button"><Icon name="camera" /> {photo?.path ? 'Replace picture' : 'Choose picture'}<input type="file" accept={photoAccept} onChange={event => { const chosen = event.target.files?.[0] ?? null; if (!chosen) { setFile(null); return } try { validatePhoto(chosen); setFile(chosen); setNotice('') } catch (error) { event.target.value = ''; setNotice(message(error)) } }} /></label>{file && <span className="chosen-file">{file.name}</span>}</div></div>
    <FormSection title="Student details"><div className="form-grid"><label className="wide">Full name<input required value={record.name} onChange={event => update('name', event.target.value)} /></label><label>Admission number<input disabled value={record.admission} placeholder="Generated when saved" /></label><label>Gender<select value={record.gender} onChange={event => update('gender', event.target.value as Form['gender'])}><option>Female</option><option>Male</option></select></label><label>Age<input required type="number" min="1" max="100" value={record.age} onChange={event => update('age', event.target.value)} /></label><label>Class<select required value={record.classId} onChange={event => update('classId', event.target.value)}>{context.classes.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Community<select required value={record.communityId} onChange={event => update('communityId', event.target.value)}>{context.communities.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><label>Status<select value={record.status} onChange={event => update('status', event.target.value as Form['status'])}><option value="active">Active</option><option value="left">Left school</option><option value="graduated">Graduated</option></select><small className="field-help">Left students are excluded from the next declared period.</small></label>{!record.id && <label>Old debt from previous records (₦)<input type="number" min="0" step="0.01" placeholder="0.00" value={record.openingDebt} onChange={event => update('openingDebt', event.target.value)} /><small className="field-help">Optional. Payments clear this debt before current fees.</small></label>}<div className="eligibility-fields"><label className="checkbox-field registration"><input type="checkbox" checked={record.registrationDue} onChange={event => update('registrationDue', event.target.checked)} /><span><strong>New student</strong></span></label><label className="checkbox-field registration"><input type="checkbox" checked={record.reportCardDue} onChange={event => update('reportCardDue', event.target.checked)} /><span><strong>Report card fee required</strong><small>Charge separately from registration; record payment when received.</small></span></label><label className="checkbox-field repeating"><input type="checkbox" checked={record.repeating} onChange={event => update('repeating', event.target.checked)} /><span><strong>Repeating student</strong></span></label><label className="checkbox-field jean"><input type="checkbox" checked={record.jean} onChange={event => update('jean', event.target.checked)} /><span><strong>Jean scholarship</strong></span></label></div>{feePreview && <FeePreviewCard preview={feePreview} registrationDue={record.registrationDue} reportCardDue={record.reportCardDue} context={context} />} {feePreviewError && <p className="inline-error full">Fee preview could not load: {feePreviewError}</p>}<label className="full">Comment<textarea rows={2} value={record.comment} onChange={event => update('comment', event.target.value)} /></label></div></FormSection>
    <FormSection title="Guardian details" optional><div className="guardian-picker"><label>Find an existing guardian<input type="search" placeholder="Search guardian name" value={guardianSearch} onChange={event => setGuardianSearch(event.target.value)} /></label><label>Link guardian<select value={guardianChoice} onChange={event => chooseGuardian(event.target.value)}><option value="none">No guardian</option><option value="new">Create a new guardian</option>{record.guardianId && !guardianOptions.some(item => item.id === record.guardianId) && <option value={record.guardianId}>{record.guardian || 'Current guardian'}</option>}{guardianOptions.map(item => <option key={item.id} value={item.id}>{item.name}{item.phone_numbers[0] ? ` · ${item.phone_numbers[0]}` : ''}</option>)}</select></label></div>{guardianError && <p className="inline-error">Guardians could not load: {guardianError}</p>}<p className="guardian-note">Select the same guardian for each sibling. One guardian can be linked to any number of children, and changes to that guardian apply to every linked child.</p>{guardianChoice !== 'none' && <div className="form-grid"><label className="wide">Guardian name<input required value={record.guardian} onChange={event => update('guardian', event.target.value)} /></label><label>Phone numbers<input placeholder="Separate with commas" value={record.phones} onChange={event => update('phones', event.target.value)} /></label><label>Guardian email<input type="email" value={record.guardianEmail} onChange={event => update('guardianEmail', event.target.value)} /></label></div>}</FormSection>
    </fieldset>{notice && <p className="auth-error" role="status">{notice}</p>}<footer>{record.id && <button type="button" className="danger-button" disabled={busy} onClick={() => void removeStudent()}>Delete student</button>}<button type="button" className="secondary-button" disabled={busy} onClick={close}>Cancel</button><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : savedId ? 'Retry picture upload' : record.id ? 'Save changes' : 'Add student'}</button></footer></form></section></div>
}
function FeePreviewCard({ preview, registrationDue, reportCardDue, context }: { preview: StudentFeePreview; registrationDue: boolean; reportCardDue: boolean; context: WorkspaceProps['context'] }) {
  const sponsorRules = Object.entries(preview.weights).map(([id, weight]) => `${context.sponsors.find(item => item.id === id)?.name ?? id.toUpperCase()} ${weight}%`)
  const reason = !preview.eligible ? 'This class or repeating status requires full tuition.' : preview.scholarship === 0 ? 'This community has no scholarship.' : preview.model === 'B' ? 'The class fixes the parent amount; the community rules split the scholarship remainder.' : 'The community percentages reduce the parent amount.'
  return <aside className="fee-preview full"><header><span>Expected current-term fee</span><strong>{money(preview.parentTuition + (registrationDue ? preview.registration : 0) + (reportCardDue ? preview.reportCard ?? 0 : 0))}</strong></header><div><span>Full tuition <strong>{money(preview.tuition)}</strong></span><span>Parent tuition <strong>{money(preview.parentTuition)}</strong></span><span>Scholarship <strong>{money(preview.scholarship)}</strong></span>{registrationDue && <span>Registration <strong>{money(preview.registration)}</strong></span>}{reportCardDue && <span>Report card <strong>{money(preview.reportCard ?? 0)}</strong></span>}</div><p>{reason}{sponsorRules.length > 0 && preview.eligible ? ` Community rules: ${sponsorRules.join(', ')}.` : ''}</p></aside>
}
function FormSection({ title, optional, children }: { title: string; optional?: boolean; children: React.ReactNode }) { return <section className="form-section"><h3>{title}{optional && <small>Optional</small>}</h3>{children}</section> }

