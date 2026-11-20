import { LoadingState } from '@/components/ui/loading-state'
import { useState, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'

export function Pager({ page, total, change, size = 50 }: { page: number; total: number; change: (page: number) => void; size?: number }) {
  return <div className="pagination"><Button type="button" variant="outline" disabled={page === 0} onClick={() => change(page - 1)}>Previous</Button><span>{total.toLocaleString()} records · Page {page + 1} of {Math.max(1, Math.ceil(total / size))}</span><Button type="button" variant="outline" disabled={(page + 1) * size >= total} onClick={() => change(page + 1)}>Next</Button></div>
}

export function ClassFilter({ value, change, required = false }: { value: string; change: (value: string) => void; required?: boolean }) {
  const { context } = useSchool()
  return <label>Class<select required={required} value={value} onChange={e => change(e.target.value)}><option value="">{required ? 'Choose class' : 'All classes'}</option>{context?.classes.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
}

export function LoadState({ error, loading, empty }: { error: string; loading: boolean; empty?: boolean }) {
  return error ? <p role="alert" className="students-error">Could not refresh records: {error}. Displayed records may be stale.</p> : loading ? <LoadingState variant="table" label="Loading records" /> : empty ? <p className="academic-empty">No records match this view.</p> : null
}

export function AcademicDrawer({ title, description, close, children, busy = false }: { title: string; description: string; close: () => void; children: ReactNode; busy?: boolean }) {
  return <Sheet open onOpenChange={open => { if (!open && !busy) close() }}><SheetContent className="academic-sheet"><SheetHeader><SheetTitle>{title}</SheetTitle><SheetDescription>{description}</SheetDescription></SheetHeader><div className="academic-sheet-body">{children}</div></SheetContent></Sheet>
}

export function TeacherPicker({ value, change, label = 'Teacher', optional = false, selectedName }: { value: string; change: (value: string) => void; label?: string; optional?: boolean; selectedName?: string }) {
  const { selected } = useSchool()
  const [search, setSearch] = useState(''), [page, setPage] = useState(0)
  const { data, error } = useRpc('teacher_register', { p_period: selected, p_status: 'active', p_search: search, p_offset: page * 50 }, !!selected)
  const teachers = data?.records.filter(t => t.is_teaching_staff) ?? []
  return <div className="academic-picker"><label>Find teaching staff<input type="search" value={search} placeholder="Search name or phone" onChange={e => { setSearch(e.target.value); setPage(0) }} /></label><label>{label}<select value={value} required={!optional} onChange={e => change(e.target.value)}><option value="">{optional ? 'Not assigned' : 'Choose teacher'}</option>{value && !teachers.some(t => t.id === value) && <option value={value}>{selectedName || 'Selected teacher'} · retained selection</option>}{teachers.map(t => <option key={t.id} value={t.id}>{t.name} · {t.title}</option>)}</select></label><LoadState error={error} loading={!data} /><Pager page={page} total={data?.total ?? 0} change={setPage} /><small>Only active teaching staff can be assigned. Non-teaching staff are excluded from the choices.</small></div>
}
