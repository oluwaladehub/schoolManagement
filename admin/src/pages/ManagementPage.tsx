import { Navigate, useParams } from 'react-router-dom'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { FeeManager } from '@/components/management/FeeManager'
import { PeriodManager } from '@/components/management/PeriodManager'
import { AccountManager } from '@/components/management/AccountManager'
export function ManagementPage({ onSignOut }: { onSignOut: () => void }) {
  const { section } = useParams()
  if (!['fees', 'periods', 'accounts'].includes(section ?? '')) return <Navigate to="/dashboard" replace />
  const title = section === 'fees' ? 'Fees & scholarship rules' : section === 'periods' ? 'Terms & sessions' : 'Account management'
  return <SchoolLayout onSignOut={onSignOut} title={title} subtitle="Administrator controls · changes are checked by the shared backend.">{section === 'fees' ? <FeeManager /> : section === 'periods' ? <PeriodManager /> : <AccountManager />}</SchoolLayout>
}
