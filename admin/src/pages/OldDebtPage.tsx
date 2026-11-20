import { StudentPayments } from '@/components/StudentPayments'
import { Fragment, useState } from 'react'
import { SchoolLayout } from '@/components/dashboard/SchoolLayout'
import { LoadState } from '@/components/academics/AcademicUi'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { useSchool } from '@/lib/school-state'
import { useRpc } from '@/lib/use-rpc'
import { money, periodLabel, type OldDebtRecord } from '@/lib/school-api'

export function OldDebtPage({ onSignOut }: { onSignOut: () => void }) {
  const { selected, context, refresh, revision } = useSchool(); const report = useRpc('old_debt_report', { p_period: selected }, !!selected)
  const [opened, setOpened] = useState<OldDebtRecord | null>(null); const period = context?.periods.find(p => p.id === selected)
  const [paymentBusy, setPaymentBusy] = useState(false)
  const current = report.data?.records.find(record => record.id === opened?.id) ?? opened
  const summary = report.data?.summary
  return <SchoolLayout onSignOut={onSignOut} title="Old debt transparency" subtitle={period ? periodLabel(period) : 'Selected-term report'}>
    <p className="review-notice">This report separates debt brought forward from the new term’s fees. Collected amounts exclude reversed receipts.</p>
    <LoadState error={report.error} loading={!report.data} />
    <div className="live-metrics"><article><small>Debt brought forward</small><strong>{summary ? money(summary.openingDebt) : '—'}</strong></article><article><small>Old debt collected this term</small><strong>{summary ? money(summary.collectedThisPeriod) : '—'}</strong></article><article><small>Old debt outstanding</small><strong>{summary ? money(summary.outstanding) : '—'}</strong></article><article><small>Students in report</small><strong>{summary?.students ?? '—'}</strong></article></div>
    <section className="management-panel"><h2>Students grouped by class</h2><p>Select a student to inspect the receipts allocated to old debt during this term.</p><div className="students-table-wrap"><table className="live-table old-debt-table"><thead><tr><th>Student</th><th>Brought forward</th><th>Collected this term</th><th>Outstanding</th><th>Payment record</th></tr></thead><tbody>{report.data?.records.map((student,index) => <Fragment key={student.id}>{(index===0||report.data!.records[index-1].classId!==student.classId)&&<tr className="student-class-divider"><th colSpan={5}>{student.className}</th></tr>}<tr><td><strong>{student.name}</strong><small>{student.admissionNumber}</small></td><td>{money(student.openingDebt)}</td><td>{money(student.collectedThisPeriod)}</td><td>{money(student.outstanding)}</td><td><Button variant="outline" onClick={()=>setOpened(student)}>View payments</Button></td></tr></Fragment>)}</tbody></table></div>{report.data?.records.length===0&&<p>No old-debt records exist for this period.</p>}</section>
    <Sheet open={!!current} onOpenChange={open=>{if(!open && !paymentBusy)setOpened(null)}}><SheetContent showCloseButton={!paymentBusy} className="student-details-sheet sm:max-w-xl">{current&&<><SheetHeader><SheetTitle>{current.name}</SheetTitle><SheetDescription>{current.admissionNumber} · {current.className}</SheetDescription></SheetHeader><div className="student-details-scroll"><div className="student-details-grid"><div><small>Brought forward</small><strong>{money(current.openingDebt)}</strong></div><div><small>Collected this term</small><strong>{money(current.collectedThisPeriod)}</strong></div><div><small>Outstanding</small><strong>{money(current.outstanding)}</strong></div></div><StudentPayments key={current.id} studentId={current.id} period={selected} revision={revision} saved={refresh} readOnly={selected !== context?.state.active_period_id} kind="old_debt" onBusyChange={setPaymentBusy} /><section className="student-detail-section"><h2>Old debt payment record</h2>{current.payments.map((payment,index)=><article className="history-entry" key={`${payment.id}-${index}`}><strong>{money(payment.amount)} · {payment.status==='reversed'?'Reversed':'Received'}</strong><p>{new Date(`${payment.date}T00:00:00`).toLocaleDateString('en-NG',{day:'numeric',month:'short',year:'numeric'})}{payment.memo?` · ${payment.memo}`:''}</p></article>)}{current.payments.length===0&&<p>No old-debt payment was recorded in this term.</p>}</section></div></>}</SheetContent></Sheet>
  </SchoolLayout>
}
