import { Spinner } from '@/components/ui/spinner'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { Button } from '@/components/ui/button'
import { LoadState, Pager } from '@/components/academics/AcademicUi'
import { PeriodManager } from '@/components/management/PeriodManager'
import { useSchool } from '@/lib/school-state'
import { useAction } from '@/lib/use-action'
import { useRpc } from '@/lib/use-rpc'
import { client, periodLabel, rpc, type SchoolSettings } from '@/lib/school-api'
import { schoolSettingsIntent } from '../../../shared/settings'

export function SettingsPage({ onSignOut }: { onSignOut: () => void }) {
  const [tab, setTab] = useState<'school' | 'academic' | 'security'>('school')
  const { context } = useSchool()
  return <SchoolLayout onSignOut={onSignOut} title="Settings" subtitle="School details, reviewed academic setup and administrator security">
    <div className="action-row settings-tabs" aria-label="Settings sections">{([['school', 'School details'], ['academic', 'Academic setup'], ['security', 'Account & security']] as const).map(([key, label]) => <Button key={key} aria-pressed={tab === key} variant={tab === key ? 'default' : 'outline'} onClick={() => setTab(key)}>{label}</Button>)}</div>
    <div hidden={tab !== 'school'}>{context?.settings ? <SchoolDetails remote={context.settings} /> : <p className="review-notice">School settings are not available yet. Apply the settings-and-term-leaders migration to the shared Supabase project, then refresh.</p>}</div>
    <div hidden={tab !== 'academic'}><PeriodManager key={context?.state.active_period_id} /><PeriodArchive /></div>
    <div hidden={tab !== 'security'}><AccountSecurity onSignOut={onSignOut} /></div>
  </SchoolLayout>
}

function SchoolDetails({ remote }: { remote: SchoolSettings }) {
  const action = useAction()
  const [saved, setSaved] = useState(remote), [draft, setDraft] = useState(remote)
  const dirty = ['school_name', 'motto', 'address', 'phone', 'email'].some(key => draft[key as keyof SchoolSettings] !== saved[key as keyof SchoolSettings])
  const stale = remote.version > saved.version
  function reload() {
    if (dirty && !window.confirm('Discard your unsaved school-detail changes and reload the saved settings?')) return
    setSaved(remote); setDraft(remote)
  }
  return <section className="management-panel"><h2>School profile</h2><p>These details are stored in Supabase and shared with the secretary portal. The school name updates the signed-in admin workspace. This does not change anyone’s login email.</p>
    {stale && <p className="review-notice">Saved settings changed. Your draft has been kept; reload before saving to avoid overwriting another administrator’s changes.</p>}
    <form className="management-form" onSubmit={e => { e.preventDefault(); void action.run(async () => {
      const result = await rpc('save_school_settings', schoolSettingsIntent(saved.version, draft))
      setSaved(result); setDraft(result); return 'School details saved.'
    }) }}><fieldset disabled={action.busy}><div className="settings-form-grid"><label>School name<input required maxLength={120} value={draft.school_name} onChange={e => setDraft(d => ({ ...d, school_name: e.target.value }))} /></label><label>Motto<input maxLength={240} value={draft.motto} onChange={e => setDraft(d => ({ ...d, motto: e.target.value }))} /></label><label>School contact email<input type="email" maxLength={254} value={draft.email} onChange={e => setDraft(d => ({ ...d, email: e.target.value }))} /></label><label>School phone<input type="tel" maxLength={80} value={draft.phone} onChange={e => setDraft(d => ({ ...d, phone: e.target.value }))} /></label><label className="settings-address">Address<textarea rows={3} maxLength={500} value={draft.address} onChange={e => setDraft(d => ({ ...d, address: e.target.value }))} /></label></div><div className="action-row"><Button type="submit" disabled={stale || !dirty}>{action.busy ? <><Spinner aria-hidden="true" /> Saving…</> : 'Save school details'}</Button><Button type="button" variant="outline" onClick={reload}>Reload saved details</Button><span className="academic-muted">{dirty ? 'Unsaved changes' : `Saved version ${saved.version}`}</span></div></fieldset><p role="status">{action.notice}</p></form>
  </section>
}

function PeriodArchive() {
  const [page, setPage] = useState(0), { select } = useSchool(), navigate = useNavigate()
  const { data, error } = useRpc('academic_archive', { p_offset: page * 20, p_limit: 20 })
  function open(period: string, path: string) { select(period); navigate(path) }
  return <section className="management-panel"><h2>Academic-period archive</h2><p>Open an earlier term’s records without changing the school’s active term. Receipt counts retain reversed receipts as historical records; no payment-entry page is opened.</p><LoadState error={error} loading={!data} empty={data?.total === 0} /><div className="students-table-wrap"><table className="live-table"><thead><tr><th>Period</th><th>Status</th><th>Active pupils</th><th>Student receipts</th><th>Subject results</th><th>Open records</th></tr></thead><tbody>{data?.records.map(p => <tr key={p.id}><td>{periodLabel(p)}</td><td>{p.status}</td><td>{p.students}</td><td>{p.receipts}</td><td>{p.results}</td><td><div className="action-row"><Button variant="outline" onClick={() => open(p.id, '/students')}>Students</Button><Button variant="outline" onClick={() => open(p.id, '/results')}>Results</Button></div></td></tr>)}</tbody></table></div><Pager page={page} size={20} total={data?.total ?? 0} change={setPage} /></section>
}

function AccountSecurity({ onSignOut }: { onSignOut: () => void }) {
  const action = useAction()
  const { connection, refresh } = useSchool()
  return <><section className="management-panel"><h2>Administrator account</h2><p>Send a password recovery link to the email on your signed-in Auth account. The school contact email above is not used for account recovery.</p><div className="action-row"><Button disabled={action.busy} onClick={() => void action.run(async () => {
    const user = await client().auth.getUser()
    if (user.error) throw user.error
    if (!user.data.user?.email) throw new Error('Your account has no recovery email. Contact the Supabase project administrator.')
    const result = await client().auth.resetPasswordForEmail(user.data.user.email, { redirectTo: `${window.location.origin}/reset-password` })
    if (result.error) throw result.error
    return 'Recovery link requested for your sign-in email. Check your inbox; delivery depends on the configured email service.'
  })}>{action.busy ? <><Spinner aria-hidden="true" /> Requesting…</> : 'Send password recovery email'}</Button><Button variant="outline" onClick={onSignOut}>Sign out</Button></div><p role="status">{action.notice}</p><p className="academic-muted">Supabase SMTP and the allowed /reset-password redirect must be configured. Passwords are never loaded or displayed here.</p><Link to="/manage/accounts">Manage student, teacher and secretary logins</Link></section><section className="management-panel"><h2>Connection & permissions</h2><p>{connection}</p><Button variant="outline" onClick={refresh}>Refresh shared records</Button><p>Only administrators can save school settings, change fee rules, manage accounts or declare periods. Secretary operational updates use the same school records. There is no destructive reset or declaration reversal here.</p></section></>
}
