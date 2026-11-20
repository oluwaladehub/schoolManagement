import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAction } from '@/lib/use-action'
import { useRpc } from '@/lib/use-rpc'
import { useSchool } from '@/lib/school-state'
import { rpc, type StudentChanges } from '@/lib/school-api'
export function EligibilityForm({ student }: { student: string }) {
  const { context, selected } = useSchool(); const action = useAction()
  const [repeating, setRepeating] = useState(''); const [jean, setJean] = useState(''); const [registered, setRegistered] = useState('')
  const [reportCard, setReportCard] = useState<boolean | null>(null)
  const current = useRpc('student_detail', { p_student: student, p_period: selected }, !!selected)
  const [overrideAction, setOverrideAction] = useState('keep'); const [amount, setAmount] = useState(''); const [reason, setReason] = useState('')
  if (selected !== context?.state.active_period_id) return null
  return <details className="student-detail-section"><summary>Registration, report card & sponsorship</summary><p>Sponsorship overrides must be reviewed before billing. The report card checkbox can be updated separately; paid or adjusted charges require an audited correction. A lower parent contribution requires an eligible sponsor.</p><form className="management-form" onSubmit={e => { e.preventDefault(); void action.run(async () => {
    const record: StudentChanges = {}
    if (reportCard !== null) record.report_card_due = reportCard
    if (repeating !== '') record.repeating = repeating === 'true'
    if (jean !== '') record.jean = jean === 'true'
    if (registered !== '') record.registration_due = registered === 'false'
    if (overrideAction !== 'keep') { record.parent_override = overrideAction === 'clear' ? null : amount; record.override_reason = reason }
    if (!Object.keys(record).length) return 'No changes selected.'
    await rpc('save_student', { p_id: student, p_record: record }); return 'Admin eligibility review saved.'
  }) }}><fieldset disabled={action.busy}>
    <label>Repeating<select value={repeating} onChange={e => setRepeating(e.target.value)}><option value="">Unchanged</option><option value="true">Repeating · full tuition</option><option value="false">Not repeating</option></select></label>
    <label>Jean tuition sponsorship<select value={jean} onChange={e => setJean(e.target.value)}><option value="">Unchanged</option><option value="true">Jean replaces community sponsors</option><option value="false">No Jean</option></select></label>
    <label>Registration before using this system<select value={registered} onChange={e => setRegistered(e.target.value)}><option value="">Unchanged</option><option value="true">Already registered · do not charge again</option><option value="false">Not previously registered</option></select></label>
    <label className="check-label"><input type="checkbox" disabled={!current.data} checked={reportCard ?? current.data?.reportCardRequired ?? false} onChange={e => setReportCard(e.target.checked)} /> Report card fee required</label><p>Charge the report card fee independently. Record payments separately when received.</p>
    <label>Parent contribution override<select value={overrideAction} onChange={e => setOverrideAction(e.target.value)}><option value="keep">Unchanged</option><option value="set">Set final parent tuition contribution</option><option value="clear">Clear override; use schedule</option></select></label>
    {overrideAction === 'set' && <label>Final parent tuition contribution (₦)<input required type="number" min="0" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} /></label>}
    {overrideAction !== 'keep' && <label>Reason<input required minLength={5} value={reason} onChange={e => setReason(e.target.value)} /></label>}
    <Button type="submit">Save admin review</Button></fieldset></form><p role="status">{action.notice}</p></details>
}
