import { useEffect, useRef, useState } from 'react'
import { Spinner } from './ui/spinner'
import { LoadingState } from './ui/loading-state'
import { schoolRpc as rpc, message, money, type PaymentReceipt } from '../lib/school-api'


type Props = { studentId: string; period: string; revision: number; disabled: boolean; readOnly: boolean; oldDebtOnly: boolean; changed: () => void; busyChanged: (busy: boolean) => void }
const labels: Record<string, string> = { registration: 'Registration', tuition: 'Tuition', report_card: 'Report card (RC)', old_debt: 'Old debt', opening_debt: 'Old debt' }

export function PaymentCorrections({ studentId, period, revision, disabled, readOnly, oldDebtOnly, changed, busyChanged }: Props) {
  const [receipts, setReceipts] = useState<PaymentReceipt[] | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editing, setEditing] = useState<PaymentReceipt | null>(null)
  const [amount, setAmount] = useState('')
  const [busy, setBusy] = useState(false)
  const [reload, setReload] = useState(0)
  const lock = useRef(false)
  const request = useRef<{ key: string; id: string } | null>(null)
  useEffect(() => {
    let alive = true
    void rpc('student_payment_receipts', { p_student: studentId, p_period: period }).then(data => {
      if (alive) { setReceipts(data); setError('') }
    }).catch(failure => { if (alive) setError(message(failure)) })
    return () => { alive = false }
  }, [studentId, period, revision, reload])
  async function correct(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current || disabled || readOnly || !editing) return
    const value = Number(amount)
    if (!amount.trim() || !Number.isFinite(value) || value < 0) { setError('Enter the correct amount, or zero to undo this payment.'); return }
    if (value === editing.amount) { setError('Change the amount or cancel the edit.'); return }
    const key = JSON.stringify([editing.id, editing.amount, amount])
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    lock.current = true; setBusy(true); busyChanged(true); setError(''); setNotice('')
    try {
      await rpc('correct_student_payment', { p_request: request.current.id, p_receipt: editing.id, p_expected: String(editing.amount), p_amount: amount })
      request.current = null; setEditing(null); setAmount(''); setReload(value => value + 1)
      setNotice(value === 0 ? 'Payment undone. The unpaid balance has been restored.' : 'Payment corrected. Paid and outstanding amounts have been updated.')
      changed()
    } catch (failure) { setError(message(failure)) }
    finally { lock.current = false; setBusy(false); busyChanged(false) }
  }
  const visible = receipts?.filter(receipt => !oldDebtOnly || receipt.category === 'old_debt' || receipt.category === 'opening_debt')
  return <div className="payment-history">
    <h4>Recorded payments</h4>
    {!receipts && !error && <LoadingState label="Loading recorded payments" />}
    {visible?.map(receipt => <article className="payment-history-entry" key={receipt.id}>
      <div><strong>{labels[receipt.category ?? ''] ?? 'Payment'}: {money(receipt.amount)}</strong><small>{new Date(receipt.created_at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos' })}</small><small>{receipt.status === 'reversed' ? 'Reversed / corrected' : 'Recorded'}</small></div>
      {!readOnly && receipt.can_edit && <button className="secondary-button" type="button" disabled={disabled || busy} onClick={() => { setEditing(receipt); setAmount(String(receipt.amount)); setError(''); setNotice('') }}>Edit payment</button>}
    </article>)}
    {visible?.length === 0 && <p>No payments recorded in this term.</p>}
    {editing && <form className="student-payment-form payment-correction-form" onSubmit={correct}>
      <p>Correct the {labels[editing.category ?? '']?.toLowerCase() ?? 'payment'} amount previously recorded as {money(editing.amount)}. Enter zero to undo it. The original entry stays in the history.</p>
      <fieldset disabled={busy || disabled || readOnly}>
        <label>Correct amount received (NGN)<input type="number" min="0" step="0.01" required value={amount} onChange={event => setAmount(event.target.value)} /></label>
        <div className="payment-correction-actions"><button className="primary-button" type="submit" disabled={busy || disabled || !amount.trim()}>{busy ? <><Spinner aria-hidden="true" /> Updating payment...</> : 'Save correction'}</button><button className="secondary-button" type="button" disabled={busy || disabled} onClick={() => { setEditing(null); setError('') }}>Cancel</button></div>
      </fieldset>
    </form>}
    {error && <p className="payment-error" role="alert">{error}</p>}
    {notice && <p className="payment-success" role="status">{notice}</p>}
  </div>
}
