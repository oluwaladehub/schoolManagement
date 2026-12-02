import { LoadingState } from '../components/ui/loading-state'
import { useEffect, useState } from 'react'
import { Icon } from '../components/Icons'
import { money, message, periodLabel, schoolRpc } from '../lib/school-api'
import type { WorkspaceProps } from '../types'

type Summary = Record<string, number>
const emptySummary: Summary = { active_students: 0, teachers: 0, owing_students: 0, left_students: 0, parent_collections: 0, parent_outstanding: 0, old_debt: 0, old_debt_collected: 0, parent_charges: 0, registration_charges: 0, registration_collections: 0, registration_outstanding: 0, graduation_charges: 0, graduation_collections: 0, graduation_outstanding: 0 }


export function DashboardPage({ context, profile, revision, navigate }: WorkspaceProps) {
  const [summary, setSummary] = useState<Summary | null>(null), [error, setError] = useState('')
  const period = context.periods.find(item => item.id === context.state.active_period_id)
  useEffect(() => {
    let alive = true
    void schoolRpc('dashboard_summary', { p_period: context.state.active_period_id }).then(data => { if (alive) { setSummary(data as Summary); setError('') } }).catch(error => { if (alive) setError(message(error)) })
    return () => { alive = false }
  }, [context.state.active_period_id, revision])
  const data = summary ?? emptySummary
  const collectionRate = data.parent_charges ? Math.min(100, Math.round((data.parent_collections / data.parent_charges) * 100)) : 0
  if (!summary && !error) return <LoadingState variant="cards" label="Loading dashboard" />
  return <div className="dashboard-page">
    <section className="dashboard-hero"><div><span className="page-eyebrow">Secretary dashboard</span><h1>Good day, {profile.display_name.split(' ')[0]}</h1><p>{period ? `${periodLabel(period)} office overview` : 'Current academic period'}</p></div><button className="primary-button" onClick={() => navigate('students')}><Icon name="plus" /> Add student</button></section>
    {error && <p className="inline-error" role="alert">Could not refresh dashboard: {error}</p>}
    <section className="stat-grid" aria-label="School statistics">
      <Stat icon="students" tone="blue" label="Active students" value={summary ? String(data.active_students) : '—'} action={() => navigate('students')} />
      <Stat icon="user" tone="green" label="Teaching staff" value={summary ? String(data.teachers) : '—'} action={() => navigate('staff')} />
      <Stat icon="warning" tone="red" label="Students owing" value={summary ? String(data.owing_students) : '—'} action={() => navigate('students')} />
      <Stat icon="money" tone="amber" label="School fees collected (tuition + RC)" value={summary ? money(data.parent_collections) : '—'} action={() => navigate('fees')} />
      <Stat icon="money" tone="green" label="Old debt collected" value={summary ? money(data.old_debt_collected) : '—'} action={() => navigate('old-debt')} />
    </section>
    <div className="dashboard-panels"><section className="panel collection-panel"><header><div><span className="panel-eyebrow">Fee position</span><h2>Term collection</h2></div><strong>{collectionRate}%</strong></header><div className="progress-track"><i style={{ width: `${collectionRate}%` }} /></div><div className="mini-stat-grid"><Mini label="Tuition + RC charged" value={money(data.parent_charges)} /><Mini label="Collected" value={money(data.parent_collections)} positive /><Mini label="Outstanding" value={money(data.parent_outstanding)} danger /><Mini label="Old debt (separate)" value={money(data.old_debt)} /></div><p className="panel-note">This collection rate covers tuition and RC only. Registration and old debt are separate. Corrections and reversed payments are reflected.</p></section>
      <section className="panel quick-panel"><span className="panel-eyebrow">Today’s work</span><h2>Student register</h2><p>Find pupils, add new admissions, update current details, guardians and optional pictures.</p><button className="quick-link" onClick={() => navigate('students')}><span><Icon name="students" /><span><strong>Open student records</strong><small>{data.active_students} active · {data.left_students} left</small></span></span><Icon name="arrow" /></button></section>
    </div>
    <section className="panel collection-panel"><header><h2>Registration (separate)</h2></header><div className="mini-stat-grid"><Mini label="Registration charged" value={money(data.registration_charges)} /><Mini label="Registration collected" value={money(data.registration_collections)} positive /><Mini label="Registration outstanding" value={money(data.registration_outstanding)} danger /></div></section>
    {period?.term === 3 && <section className="panel collection-panel"><header><h2>Graduation (separate)</h2></header><div className="mini-stat-grid"><Mini label="Graduation charged" value={money(data.graduation_charges)} /><Mini label="Graduation collected" value={money(data.graduation_collections)} positive /><Mini label="Graduation outstanding" value={money(data.graduation_outstanding)} danger /></div></section>}
    <section className="panel period-panel"><div className="period-icon"><Icon name="school" /></div><div><span className="panel-eyebrow">Current period</span><h2>{period ? periodLabel(period) : 'Academic period'}</h2><p>{period?.approved_at ? 'Fee schedule approved. New active students are billed automatically when saved.' : 'The fee schedule is awaiting admin approval. Students can still be registered.'}</p></div><span className={`period-badge ${period?.approved_at ? 'approved' : ''}`}>{period?.approved_at ? 'Approved' : 'Awaiting approval'}</span></section>
  </div>
}

function Stat({ icon, tone, label, value, action }: { icon: 'students' | 'user' | 'warning' | 'money'; tone: string; label: string; value: string; action?: () => void }) {
  const content = <><span className={`stat-icon ${tone}`}><Icon name={icon} /></span><div><small>{label}</small><strong>{value}</strong></div>{action && <Icon name="arrow" />}</>
  return action ? <button className="stat-card" onClick={action}>{content}</button> : <article className="stat-card">{content}</article>
}
function Mini({ label, value, positive, danger }: { label: string; value: string; positive?: boolean; danger?: boolean }) { return <div><small>{label}</small><strong className={positive ? 'positive' : danger ? 'danger' : ''}>{value}</strong></div> }
