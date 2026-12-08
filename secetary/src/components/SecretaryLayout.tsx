import { Skeleton } from './ui/skeleton'
import { useState, type ReactNode } from 'react'
import { Icon } from './Icons'
import { periodLabel } from '../lib/school-api'
import type { SchoolContext } from '../lib/school-api'
import type { SecretaryPage, SecretaryProfile } from '../types'

export function SecretaryLayout({ children, context, error, page, profile, connection, navigate, signOut }: { children: ReactNode; context: SchoolContext; error: string; page: SecretaryPage; profile: SecretaryProfile; connection: string; navigate: (page: SecretaryPage) => void; signOut: () => void }) {
  const [open, setOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('secretary-sidebar-collapsed') === 'true')
  const period = context.periods.find(item => item.id === context.state.active_period_id)
  const go = (next: SecretaryPage) => { navigate(next); setOpen(false) }
  const toggleCollapsed = () => setCollapsed(value => { localStorage.setItem('secretary-sidebar-collapsed', String(!value)); return !value })
  return <div className="portal-shell">
    <aside className={`sidebar ${open ? 'is-open' : ''} ${collapsed ? 'is-collapsed' : ''}`}><div className="sidebar-brand"><span>W</span><div className="sidebar-copy"><strong>Wesley</strong><small>Secretary portal</small></div><button className="icon-button sidebar-close" aria-label="Close navigation" onClick={() => setOpen(false)}><Icon name="close" /></button></div>
      <button className="icon-button sidebar-collapse" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} onClick={toggleCollapsed}><Icon name={collapsed ? 'expand' : 'collapse'} size={17} /></button>
      <nav aria-label="Secretary pages"><small className="sidebar-copy">Workspace</small>{([['dashboard', 'dashboard', 'Dashboard'], ['students', 'students', 'Students'], ['staff', 'user', 'Staff'], ['fees', 'money', 'Fees & payments'], ['old-debt', 'warning', 'Old debt records'], ['subjects', 'school', 'Subjects'], ['guardians', 'students', 'Guardians'], ['results', 'edit', 'Results'], ['gallery', 'camera', 'Gallery']] as const).map(([id, icon, label]) => <button key={id} title={collapsed ? label : undefined} className={page === id ? 'active' : ''} onClick={() => go(id)}><Icon name={icon} /><span className="sidebar-copy">{label}</span></button>)}</nav>
      <div className="sidebar-profile"><span><Icon name="user" /></span><div className="sidebar-copy"><strong>{profile.display_name}</strong><small>Secretary</small></div><button className="icon-button sidebar-signout" aria-label="Sign out" title="Sign out" onClick={signOut}><Icon name="logout" /></button></div>
    </aside>{open && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setOpen(false)} />}
    <div className={`portal-main ${collapsed ? 'is-sidebar-collapsed' : ''}`}><header className="topbar"><button className="icon-button menu-button" aria-label="Open navigation" onClick={() => setOpen(true)}><Icon name="menu" /></button><div><small>Current academic period</small><strong>{period ? periodLabel(period) : <Skeleton className="ui-inline-skeleton" />}</strong></div><div className="topbar-status"><i className={connection.includes('connected') ? 'online' : ''} />{connection}</div></header>
      {error && <div className="workspace-error" role="alert"><Icon name="warning" /> {error}</div>}<main className="page-content">{children}</main>
    </div>
  </div>
}
