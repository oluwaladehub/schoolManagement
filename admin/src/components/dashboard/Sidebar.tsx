import { BarChart3, BookOpen, ClipboardCheck, GraduationCap, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen, School, Settings, ShieldCheck, Users, WalletCards } from 'lucide-react'
import { NavLink } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useSchool } from '@/lib/school-state'

const navigation = [
  { label: 'Dashboard', icon: LayoutDashboard, path: '/dashboard' }, { label: 'Students', icon: Users, path: '/students' },
  { label: 'Teachers', icon: GraduationCap, path: '/teachers' }, { label: 'Classes', icon: School, path: '/classes' }, { label: 'Subjects', icon: BookOpen, path: '/subjects' },
  { label: 'Fee schedules', icon: WalletCards, path: '/manage/fees' },
  { label: 'Accounts', icon: ShieldCheck, path: '/manage/accounts' }, { label: 'Terms & sessions', icon: School, path: '/manage/periods' },
  { label: 'Results', icon: ClipboardCheck, path: '/results' }, { label: 'Reports', icon: BarChart3, path: '/reports' },
]

type SidebarProps = {
  collapsed?: boolean
  compact?: boolean
  onCollapsedChange?: (collapsed: boolean) => void
  onSignOut: () => void
}

export function Sidebar({ collapsed = false, compact = false, onCollapsedChange, onSignOut }: SidebarProps) {
  const isCollapsed = collapsed && !compact
  const { context } = useSchool()
  const schoolName = context?.settings?.school_name ?? 'Wesley Admin'
  return <aside className={cn('sidebar', isCollapsed && 'is-collapsed', compact && 'sidebar-compact')}>
    <div className="sidebar-brand"><span className="brand-mark">{Array.from(schoolName)[0]?.toUpperCase()}</span><div className="collapsible-copy"><strong>{schoolName}</strong><small>School management</small></div></div>
    {onCollapsedChange && <Button type="button" variant="ghost" size="icon" className="collapse-button" onClick={() => onCollapsedChange(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>{collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}</Button>}
    <nav aria-label="Admin navigation"><p className="collapsible-copy">Workspace</p>{navigation.map(({ label, icon: Icon, path }) => path ? <NavLink key={label} to={path} title={isCollapsed ? label : undefined} className={({ isActive }) => cn('nav-item', isActive && 'active')}><Icon /><span className="collapsible-copy">{label}</span></NavLink> : <button key={label} title={isCollapsed ? label : undefined} type="button" className="nav-item" disabled><Icon /><span className="collapsible-copy">{label}</span></button>)}</nav>
    <div className="sidebar-bottom"><NavLink to="/settings" title={isCollapsed ? 'Settings' : undefined} className={({ isActive }) => cn('nav-item', isActive && 'active')}><Settings /><span className="collapsible-copy">Settings</span></NavLink><div className="admin-mini"><span>WA</span><div className="collapsible-copy"><strong>Wesley Admin</strong><small>Administrator</small></div></div><Button variant="ghost" onClick={onSignOut} className="logout-button" title={isCollapsed ? 'Sign out' : undefined}><LogOut /><span className="collapsible-copy">Sign out</span></Button><div className="secure-note collapsible-copy"><ShieldCheck /> Protected admin workspace</div></div>
  </aside>
}
