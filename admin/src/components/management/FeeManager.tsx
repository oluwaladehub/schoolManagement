import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useSchool } from '@/lib/school-state'
import { useAction } from '@/lib/use-action'
import { useRpc } from '@/lib/use-rpc'
import { client, message, money, periodLabel, rpc, type FeeRate, type SponsorRate, type Period } from '@/lib/school-api'
export function FeeManager() {
  const { context } = useSchool(); const [choice, setChoice] = useState(''); const [reload, setReload] = useState(0)
  const period = context?.periods.find(p => p.id === (choice || context.state.active_period_id))
  return <><section className="management-panel"><label>Fee schedule<select value={period?.id ?? ''} onChange={e => setChoice(e.target.value)}>{context?.periods.map(p => <option key={p.id} value={p.id}>{periodLabel(p)} · {p.status}{p.approved_at ? ' · Approved' : ' · Awaiting approval'}</option>)}</select></label><p>This selector reviews settings only. It does not change the active school term.</p><Button variant="outline" onClick={() => setReload(v => v + 1)}>Reload saved schedule</Button></section>{period && <FeeEditor key={`${period.id}-${reload}`} initial={period} />}</>
}
function FeeEditor({ initial }: { initial: Period }) {
  const { context } = useSchool(); const action = useAction()
  const [period, setPeriod] = useState(initial); const [rates, setRates] = useState<FeeRate[] | null>(null); const [weights, setWeights] = useState<SponsorRate[]>([])
  const [model, setModel] = useState(initial.model); const [registration, setRegistration] = useState(String(initial.registration_amount)); const [error, setError] = useState(''); const [dirty, setDirty] = useState(false)
  useEffect(() => {
    let alive = true
    async function load() {
      const [p, r, w] = await Promise.all([client().from('academic_periods').select('*').eq('id', initial.id).single(), client().from('class_fee_rates').select('class_id,tuition,parent_contribution,graduation').eq('period_id', initial.id), client().from('community_sponsor_rates').select('community_id,sponsor_id,weight').eq('period_id', initial.id)])
      if (p.error || r.error || w.error) throw new Error((p.error || r.error || w.error)!.message)
      if (alive) { setPeriod(p.data); setModel(p.data.model); setRegistration(String(p.data.registration_amount)); setRates(r.data); setWeights(w.data) }
    }
    void load().catch(e => { if (alive) setError(message(e)) }); return () => { alive = false }
  }, [initial.id])
  const locked = !!period.approved_at || period.status === 'closed'
  const billing = useRpc('billing_preview', { p_period: initial.id }, !locked && !dirty)
  function updateRate(id: string, key: 'tuition' | 'parent_contribution' | 'graduation', value: string) { setDirty(true); setRates(rows => rows!.map(r => r.class_id === id ? { ...r, [key]: Number(value) } : r)) }
  return <section className="management-panel"><h2>{periodLabel(period)} · {locked ? 'Approved / read-only' : 'Draft review'}</h2><p>Workbook rates are reference values only. Approval freezes this schedule and bills active students if this is the active term. Future-term approval does not declare the term.</p>{error && <p className="students-error">{error}</p>}
    {rates && <form className="management-form" onSubmit={e => { e.preventDefault(); void action.run(async () => { await rpc('save_fee_configuration', { p_period: period.id, p_version: period.config_version, p_model: model, p_registration: registration, p_rates: rates, p_weights: weights }); setPeriod(p => ({ ...p, config_version: p.config_version + 1, model, registration_amount: Number(registration) })); setDirty(false); return 'Draft saved. Review before approving.' }) }}><fieldset disabled={locked || action.busy}>
      <div className="filter-row"><label>Scholarship fee model<select value={model} onChange={e => { setModel(e.target.value as 'A' | 'B'); setDirty(true) }}><option value="B">Model B · Fixed parent contribution</option><option value="A">Model A · Percent of gross tuition</option></select></label><label>Lifetime registration (₦)<input type="number" min="0" step="0.01" required value={registration} onChange={e => { setRegistration(e.target.value); setDirty(true) }} /></label></div>
      <div className="students-table-wrap"><table className="live-table"><thead><tr><th>Class</th><th>Tuition ₦</th><th>Model B parent ₦</th><th>Term 3 graduation ₦</th></tr></thead><tbody>{context?.classes.map(c => { const r = rates.find(r => r.class_id === c.id); return r && <tr key={c.id}><td>{c.name}</td>{(['tuition', 'parent_contribution', 'graduation'] as const).map(key => <td key={key}><input aria-label={`${c.name} ${key}`} type="number" min="0" step="0.01" required disabled={key === 'graduation' && period.term !== 3} value={r[key]} onChange={e => updateRate(c.id, key, e.target.value)} /></td>)}</tr> })}</tbody></table></div>
      <h3>Community scholarship rules</h3><p>These are rule weights, not money accounts. Model A uses the combined percentage to calculate the student's tuition. Model B uses the class's fixed parent contribution when the community qualifies. A zero-weight community receives no automatic reduction.</p>
      <div className="students-table-wrap"><table className="live-table"><thead><tr><th>Community</th>{context?.sponsors.filter(s => s.id !== 'jean').map(s => <th key={s.id}>{s.name}</th>)}</tr></thead><tbody>{context?.communities.map(c => <tr key={c.id}><td>{c.name}</td>{context.sponsors.filter(s => s.id !== 'jean').map(s => <td key={s.id}><input aria-label={`${c.name} ${s.name} weight`} type="number" min="0" max="100" step="0.000001" value={weights.find(w => w.community_id === c.id && w.sponsor_id === s.id)?.weight ?? 0} onChange={e => { setDirty(true); setWeights(rows => [...rows.filter(w => w.community_id !== c.id || w.sponsor_id !== s.id), { community_id: c.id, sponsor_id: s.id, weight: Number(e.target.value) }]) }} /></td>)}</tr>)}</tbody></table></div>
      <Button disabled={!dirty} type="submit">Save draft changes</Button></fieldset></form>}
    {!locked && rates && <form className="management-form" onSubmit={e => { e.preventDefault(); void action.run(async () => { await rpc('approve_fee_configuration', { p_period: period.id, p_version: period.config_version }); setPeriod(p => ({ ...p, approved_at: new Date().toISOString() })); return 'Fee schedule approved.' }) }}><fieldset disabled={dirty || action.busy}><label className="check-label"><input required type="checkbox" /> I reviewed every class, the sponsorship model, registration and any Term 3 graduation charges.</label><Button type="submit">Approve this fee schedule</Button></fieldset>{dirty && <p>Save draft changes before approval.</p>}</form>}
    {!locked && <div className="review-notice"><strong>Saved-schedule billing preview</strong>{dirty ? <p>Save changes to calculate a fresh preview.</p> : billing.error ? <p role="alert">Resolve before approval: {billing.error}</p> : billing.data ? <p>{billing.data.unbilled} unbilled students · New student fees {money(billing.data.parent_charges)}. {period.status === 'draft' && 'New-term enrolments are projected on the declaration screen.'}</p> : <p>Calculating…</p>}</div>}
    <p role="status">{action.notice}</p><p>Jean replaces eligible community sponsorship. Repeaters, Pre-Nursery and Nursery 1 always owe full tuition. Parent overrides require an eligible sponsor and an admin reason.</p>
  </section>
}
