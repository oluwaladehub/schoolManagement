import { Skeleton } from '@/components/ui/skeleton'
import { Link } from 'react-router-dom'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { PreviousTermLeaders } from '@/components/dashboard/PreviousTermLeaders'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { money, periodLabel } from '@/lib/school-api'
export function DashboardPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected, context } = useSchool()
  const { data, error } = useRpc('dashboard_summary', { p_period: selected }, !!selected)
  const period = context?.periods.find(p => p.id === selected)
  const metrics = [['Active students', 'active_students', false], ['Active teachers (now)', 'teachers', false], ['School fees charged (tuition + RC)', 'parent_charges', true], ['School fees collected (tuition + RC)', 'parent_collections', true], ['Registration charged', 'registration_charges', true], ['Registration collected', 'registration_collections', true], ['Registration outstanding', 'registration_outstanding', true], ['Old debt collected this term', 'old_debt_collected', true], ['School fees outstanding (tuition + RC)', 'parent_outstanding', true], ['Old student debt', 'old_debt', true], ['Students owing (any balance)', 'owing_students', false], ['Left school', 'left_students', false]] as const
  return <SchoolLayout onSignOut={onSignOut} title="School overview" subtitle={period ? periodLabel(period) : <Skeleton className="ui-inline-skeleton" />}>
    {error && <p className="students-error" role="alert">{error}</p>}
    {period && !period.approved_at && <p className="review-notice">Billing is blocked until this term’s fee schedule is approved. <Link to="/manage/fees">Review fees and scholarship rules</Link></p>}
    <div className="live-metrics">{metrics.map(([label, key, currency]) => key==='old_debt_collected'?<Link className="metric-link" to="/old-debt" key={key}><small>{label}</small><strong>{data?money(data[key]):<Skeleton className="ui-inline-skeleton" />}</strong><span>View class and student records →</span></Link>:<article key={key}><small>{label}</small><strong>{data ? currency ? money(data[key]) : data[key] : <Skeleton className="ui-inline-skeleton" />}</strong></article>)}</div>
    {period?.term === 3 && <div className="live-metrics">{([['Graduation charged','graduation_charges'],['Graduation collected','graduation_collections'],['Graduation outstanding','graduation_outstanding']] as const).map(([label,key]) => <article key={key}><small>{label}</small><strong>{data ? money(data[key]) : <Skeleton className="ui-inline-skeleton" />}</strong></article>)}</div>}
    <PreviousTermLeaders />
    <section className="management-panel"><h2>Student fees, payments and scholarship rules</h2><p>Secretary updates appear here through shared records. Fees charged are what students/parents owe after approved scholarship rules—not gross tuition or expected scholarship funding.</p><p>School fees cover tuition and RC only. Registration, graduation and old debt are shown separately. Payment corrections and reversals update their own categories.</p><div className="action-row"><Link to="/students">Student register</Link><Link to="/manage/fees">Scholarship rules</Link><Link to="/manage/periods">Review next term</Link></div></section>
  </SchoolLayout>
}
