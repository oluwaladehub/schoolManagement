import { Skeleton } from '@/components/ui/skeleton'
import { Menu } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useSchool } from '@/lib/school-state'
import { periodLabel } from '@/lib/school-api'
import { Sidebar } from './Sidebar'
export function AdminTopbar({ onSignOut }: { onSignOut: () => void }) {
  const { context, selected, select } = useSchool()
  const active = context?.periods.find(p => p.id === context.state.active_period_id)
  return <header className="topbar reference-topbar">
    <Sheet><SheetTrigger asChild><Button variant="outline" size="icon" className="mobile-menu"><Menu /><span className="sr-only">Open navigation</span></Button></SheetTrigger><SheetContent side="left" className="p-0"><SheetTitle className="sr-only">Navigation</SheetTitle><Sidebar compact onSignOut={onSignOut} /></SheetContent></Sheet>
    <div className="period-summary"><strong>School’s active period</strong><span>{active ? periodLabel(active) : <Skeleton className="ui-inline-skeleton" />}</span></div>
    <label className="period-browser">Viewing<select aria-label="View academic period" value={selected} onChange={e => select(e.target.value)}>{context?.periods.filter(p => p.status !== 'draft').map(p => <option key={p.id} value={p.id}>{periodLabel(p)}{p.status === 'closed' ? ' · Historical' : ''}</option>)}</select></label>
    {selected && selected !== active?.id && <span className="history-label">Historical view · active term unchanged</span>}
    <Button variant="ghost" onClick={onSignOut}>Sign out</Button>
  </header>
}
