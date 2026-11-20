import { LoadingState } from '@/components/ui/loading-state'
import { useState, type ReactNode } from 'react'
import { AdminTopbar } from './AdminTopbar'
import { Sidebar } from './Sidebar'
import { useSchool } from '@/lib/school-state'
import { Button } from '@/components/ui/button'
export function SchoolLayout({ children, onSignOut, title, subtitle }: { children: ReactNode; onSignOut: () => void; title: string; subtitle: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const school = useSchool()
  return <div className={`dashboard-shell reference-dashboard ${collapsed ? 'sidebar-collapsed' : ''}`}><Sidebar collapsed={collapsed} onCollapsedChange={setCollapsed} onSignOut={onSignOut} /><main className="dashboard-main"><AdminTopbar onSignOut={onSignOut} /><div className="students-content"><section className="students-heading"><div><p className="reference-eyebrow">{school.context?.settings?.school_name ?? 'Wesley'} administration</p><h1>{title}</h1><span>{subtitle}</span></div><span className="sync-label">{school.connection}</span></section>{school.error && <div className="students-error" role="alert">{school.error} <Button variant="outline" onClick={school.refresh}>Retry</Button></div>}{school.context ? children : <LoadingState variant="cards" label="Loading school settings" />}</div></main></div>
}
