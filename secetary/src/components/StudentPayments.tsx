import { PaymentCorrections } from './PaymentCorrections'
import { useEffect, useRef, useState } from 'react'
import { Spinner } from './ui/spinner'
import { LoadingState } from './ui/loading-state'
import { schoolRpc as rpc, message, money, type StudentRecord } from '../lib/school-api'


type Props = { studentId: string; period: string; revision: number; saved: () => void; kind?: 'general' | 'old_debt'; disabled?: boolean; readOnly?: boolean; onBusyChange?: (busy: boolean) => void }
export function StudentPayments({ studentId, period, revision, saved, kind = 'general', disabled = false, readOnly = false, onBusyChange }: Props) {
  const [student, setStudent] = useState<StudentRecord | null>(null)
  const [loadError, setLoadError] = useState('')
  const [reload, setReload] = useState(0)
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState<'registration' | 'tuition' | 'report_card' | 'old_debt'>(kind === 'old_debt' ? 'old_debt' : 'tuition')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const lock = useRef(false)
  const pending = useRef<{ key: string; id: string } | null>(null)
  useEffect(() => {
    let alive = true
    void rpc('student_detail', { p_student: studentId, p_period: period }).then(data => {
      if (alive) { setStudent(data); setLoadError(data ? '' : 'Student records could not be found for this term.') }
    }).catch(failure => { if (alive) setLoadError(message(failure)) })
    return () => { alive = false }
  }, [studentId, period, revision, reload])
  const limit = !student ? 0 : category === 'old_debt' ? student.oldDebt : category === 'registration' ? student.registrationCurrentDue : category === 'report_card' ? student.reportCardCurrentDue : student.tuitionDue
  const available = !student ? 0 : kind === 'old_debt' ? student.oldDebt : student.tuitionDue + student.registrationCurrentDue + student.reportCardCurrentDue + student.oldDebt

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current || busy || disabled || readOnly || !student || loadError) return
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0 || value > limit) { setError(`Enter an amount greater than zero and up to ${money(limit)}.`); return }
    const key = JSON.stringify([studentId, category, amount])
    if (pending.current?.key !== key) pending.current = { key, id: crypto.randomUUID() }
    lock.current = true; setBusy(true); onBusyChange?.(true); setNotice(''); setError('')
    try {
      await rpc('record_payment', { p_request: pending.current.id, p_payer: 'parent', p_student: studentId, p_sponsor: null, p_amount: amount, p_date: null, p_memo: '', p_category: category })
      pending.current = null; setAmount(''); setNotice(`Payment of ${money(value)} recorded.`)
      setReload(value => value + 1); saved()
    } catch (failure) { setError(message(failure)) }
    finally { lock.current = false; setBusy(false); onBusyChange?.(false) }
  }

  return <section className="student-payments" aria-label="Student fees and payments">
    <h3>{kind === 'old_debt' ? 'Record old debt payment' : 'Fees paid'}</h3>
    {loadError && <div role="alert"><p className="payment-error">{loadError}</p><button className="secondary-button" type="button" disabled={busy} onClick={() => { setLoadError(''); setReload(value => value + 1) }}>Retry balances</button></div>}
    {!student && !loadError && <LoadingState label="Loading payment balances" />}
    {student && <>
      {kind === 'old_debt' ? <div className="student-payment-summary"><div><small>Old debt outstanding</small><strong>{money(student.oldDebt)}</strong></div></div> : <div className="student-payment-summary"><div><small>School fees paid (tuition + RC)</small><strong>{money(student.schoolFeePaid)}</strong></div><div><small>School fees total (tuition + RC)</small><strong>{money(student.schoolFeeTotal)}</strong></div><div><small>School fees outstanding</small><strong>{money(student.schoolFeeDue)}</strong></div><div><small>Registration total</small><strong>{money(student.registrationTotal)}</strong></div><div><small>Registration paid</small><strong>{money(student.registrationPaid)}</strong></div><div><small>Registration outstanding</small><strong>{money(student.registrationDue)}</strong></div><div><small>Report card outstanding</small><strong>{money(student.reportCardDue)}</strong></div></div>}
      {readOnly ? <p>Open the active term to record a payment.</p> : available <= 0 ? <p className="payment-success">{kind === 'old_debt' ? 'No outstanding old debt.' : 'No outstanding fees or old debt.'}</p> : <form onSubmit={submit} className="student-payment-form" aria-busy={busy}>
        <p>{kind === 'old_debt' ? 'This payment goes only towards old debt.' : 'Choose registration, tuition, report card, or old debt. Each payment goes only towards the selected fee.'}</p>
        <fieldset disabled={busy || disabled || !!loadError}>
          {kind !== 'old_debt' && <label>Payment for<select value={category} onChange={event => { setCategory(event.target.value as typeof category); setAmount(''); setError(''); setNotice('') }}><option value="registration">Registration</option><option value="tuition">Tuition</option><option value="report_card">Report card (RC)</option><option value="old_debt">Old debt</option></select></label>}
          <label>Amount received (NGN)<input type="number" required min="0.01" step="0.01" max={limit} value={amount} onChange={event => { setAmount(event.target.value); setError(''); setNotice('') }} /></label>
          <small className="payment-limit">Outstanding for selected payment: {money(limit)}</small>
          <button className="primary-button" type="submit" disabled={busy || disabled || !amount || limit <= 0}>{busy ? <><Spinner aria-hidden="true" /> Recording payment...</> : 'Record payment'}</button>
        </fieldset>
      </form>}
    </>}
    <PaymentCorrections studentId={studentId} period={period} revision={revision + reload} disabled={busy || disabled} readOnly={readOnly} oldDebtOnly={kind === 'old_debt'} changed={() => { setReload(value => value + 1); saved() }} busyChanged={value => { setBusy(value); onBusyChange?.(value) }} />
    {error && <p className="payment-error" role="alert">{error}</p>}
    {notice && <p className="payment-success" role="status">{notice}</p>}
  </section>
}
