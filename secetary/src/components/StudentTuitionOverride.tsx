import { useEffect, useRef, useState } from 'react'
import { Spinner } from './ui/spinner'
import { LoadingState } from './ui/loading-state'
import { schoolRpc as rpc, message, money, type StudentTuitionSetting } from '../lib/school-api'


type Props = { studentId: string; period: string; revision: number; saved: () => void; disabled?: boolean; readOnly?: boolean; onBusyChange: (busy: boolean) => void; onSettingChange?: (setting: StudentTuitionSetting) => void }
type Draft = { enabled: boolean; amount: string; version: number }

export function StudentTuitionOverride({ studentId, period, revision, saved, disabled = false, readOnly = false, onBusyChange, onSettingChange }: Props) {
  const [setting, setSetting] = useState<StudentTuitionSetting | null>(null)
  const [draft, setDraft] = useState<Draft | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [reload, setReload] = useState(0)
  const lock = useRef(false)
  useEffect(() => {
    let alive = true
    void rpc('student_tuition_setting', { p_student: studentId, p_period: period }).then(data => {
      if (alive) { setSetting(data); onSettingChange?.(data); setError('') }
    }).catch(failure => { if (alive) setError(message(failure)) })
    return () => { alive = false }
  }, [studentId, period, revision, reload, onSettingChange])
  const enabled = draft?.enabled ?? (setting?.override != null)
  const amount = draft?.amount ?? String(setting?.override ?? setting?.charged ?? '')
  const editable = !!setting && !disabled && !readOnly && !busy
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (lock.current || !editable || !draft || !setting) return
    lock.current = true; setBusy(true); onBusyChange(true); setError(''); setNotice('')
    try {
      await rpc('set_student_tuition_override', { p_student: studentId, p_period: period, p_expected: draft.version, p_amount: draft.enabled ? draft.amount : null })
      setDraft(null); setReload(value => value + 1); saved()
      setNotice(draft.enabled ? 'Custom tuition saved for this student.' : 'Normal tuition restored for this student.')
    } catch (failure) { setError(message(failure)) }
    finally { lock.current = false; setBusy(false); onBusyChange(false) }
  }
  return <section className="student-payments student-tuition-override" aria-label="Personal tuition override">
    <h3>Personal tuition</h3>
    {!setting && !error && <LoadingState label="Loading student tuition" />}
    {setting && <>
      <p>Normal tuition: <strong>{money(setting.standard)}</strong>. Current student tuition: <strong>{money(setting.charged)}</strong>.</p>
      <p>This setting applies only to this student in this term. Registration and report card fees stay separate.</p>
      <form className="student-payment-form" onSubmit={submit} aria-busy={busy}>
        <fieldset disabled={!editable}>
          <label className="tuition-override-toggle"><input type="checkbox" checked={enabled} onChange={event => { setDraft({ enabled: event.target.checked, amount, version: draft?.version ?? setting.version }); setError(''); setNotice('') }} /> Use custom tuition for this student</label>
          {enabled && <label>Custom tuition amount (NGN)<input type="number" min={setting.standard} step="0.01" required value={amount} onChange={event => { setDraft({ enabled: true, amount: event.target.value, version: draft?.version ?? setting.version }); setError(''); setNotice('') }} /></label>}
          {!readOnly && <button className="primary-button" type="submit" disabled={!editable || !draft}>{busy ? <><Spinner aria-hidden="true" /> Saving tuition...</> : 'Save tuition'}</button>}
        </fieldset>
      </form>
    </>}
    {error && <p className="payment-error" role="alert">{error}</p>}
    {error && <button className="secondary-button" type="button" disabled={busy || disabled} onClick={() => { setDraft(null); setError(''); setReload(value => value + 1) }}>Reload tuition</button>}
    {notice && <p className="payment-success" role="status">{notice}</p>}
  </section>
}
