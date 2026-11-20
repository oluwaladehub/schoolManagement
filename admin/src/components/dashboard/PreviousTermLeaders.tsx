import { LoadingState } from '@/components/ui/loading-state'
import { Trophy } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { useRpc } from '@/lib/use-rpc'
import { useSchool } from '@/lib/school-state'
import { periodLabel } from '@/lib/school-api'

export function PreviousTermLeaders() {
  const { context, select, selected } = useSchool(), navigate = useNavigate()
  const { data: snapshot, error } = useRpc('previous_term_leaders', {}, !!context)
  // Do not label an old snapshot as current while a declaration is refreshing.
  const data = snapshot?.current.id === context?.state.active_period_id ? snapshot : null
  return <section className="management-panel previous-leaders"><div className="academic-section-heading"><div><span className="academic-eyebrow"><Trophy size={18} /> Academic achievement</span><h2>Previous term’s top three students</h2><p>{data?.previous ? `Results from ${periodLabel(data.previous)}` : 'Previous-term results'}</p></div>{data?.previous && <Button variant="outline" onClick={() => { select(data.previous!.id); navigate('/results') }}>View source results</Button>}</div>
    {error && <p className="students-error" role="alert">Could not refresh the ranking: {error}. Any displayed ranking may be stale.</p>}
    {!data && !error && <LoadingState variant="cards" label="Loading previous-term results" />}
    {data && !data.previous && <p className="academic-empty">No previous term exists yet. Leaders will appear after the first term is completed and the next term is declared.</p>}
    {data?.previous && <><p className="academic-muted">For the school’s current term: {periodLabel(data.current)}.{selected !== data.current.id && ' This ranking stays tied to the active term, even while you browse historical data.'}</p><div className="leader-grid">{data.leaders.map(s => <article className="leader-card" key={s.id}><span className="leader-rank">{s.tied ? 'Joint ' : ''}#{s.rank}</span><h3>{s.name}</h3><p>{s.class_name} · {s.admission_number}</p><strong className="leader-average">{s.average.toFixed(2)}<small>% average</small></strong><span>{s.subjects} published subjects</span></article>)}</div>{!data.leaders.length && <p className="academic-empty">No complete, published results are available for the previous term yet.</p>}<p className="academic-muted">Top three across the school, from {data.qualified} qualifying students active in that term. All curriculum subjects must have published scores. Ranking uses the unrounded average; equal averages share a rank, with admission number ordering deciding which three are displayed. Historical corrections refresh this ranking.</p></>}
  </section>
}
