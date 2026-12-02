import { Skeleton } from '@/components/ui/skeleton'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { LoadState } from '@/components/academics/AcademicUi'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { money, periodLabel } from '@/lib/school-api'
import { grade } from '../../../shared/academics'

export function ReportsPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected, context } = useSchool()
  const classes = useRpc('class_register', { p_period: selected }, !!selected)
  const finance = useRpc('dashboard_summary', { p_period: selected }, !!selected)
  const period = context?.periods.find(p => p.id === selected)
  const metrics = [['Tuition + RC charged this term', 'parent_charges'], ['Tuition + RC collected this term', 'parent_collections'], ['Tuition + RC outstanding', 'parent_outstanding'], ['Registration charged', 'registration_charges'], ['Registration collected', 'registration_collections'], ['Registration outstanding', 'registration_outstanding'], ['Old debt collected', 'old_debt_collected'], ['Old student debt', 'old_debt']] as const
  return <SchoolLayout onSignOut={onSignOut} title="School reports" subtitle={period ? periodLabel(period) : 'Selected-term reports'}>
    <p className="review-notice">This report tracks student fees after scholarship rules, actual student/parent payments and unpaid balances. Scholarship rules determine the contribution; scholarship funding is not part of the ledger.</p>
    {finance.error && <p role="alert" className="students-error">{finance.error}</p>}<div className="live-metrics">{metrics.map(([label, key]) => <article key={key}><small>{label}</small><strong>{finance.data ? money(finance.data[key]) : <Skeleton className="ui-inline-skeleton" />}</strong></article>)}</div>
    <section className="management-panel"><h2>Class coverage & published performance</h2><p>Counts below include active pupils in the selected term. Averages use published subject scores only; missing and draft scores are excluded. This is not a ranking of students or classes.</p><LoadState error={classes.error} loading={!classes.data} /><div className="students-table-wrap"><table className="live-table academic-table"><thead><tr><th>Class</th><th>Active pupils</th><th>Class teacher</th><th>Subjects</th><th>Assigned staff</th><th>Published scores</th><th>Published average</th></tr></thead><tbody>{classes.data?.map(c => <tr key={c.id}><td><strong>{c.name}</strong></td><td>{c.students}</td><td>{c.lead_teacher || 'Not assigned'}</td><td>{c.subjects}</td><td>{c.teachers}</td><td>{c.published_results}</td><td>{c.average === null ? '—' : `${c.average.toFixed(2)}% · ${grade(c.average)}`}</td></tr>)}</tbody></table></div></section>
    <section className="management-panel"><h2>Reading this report</h2><p>Term charges and collections belong to the selected period. School-fee balances cover tuition and RC for the selected term. Registration and earlier unpaid debt appear separately, with recorded corrections reflected. They are not a frozen statement of what was known on the last day of that term.</p><p>Enrolment class and school age are preserved by period. Staff contacts remain current. Opening a new term creates a new result view; it does not erase or copy past scores.</p></section>
  </SchoolLayout>
}
