import { Spinner } from './spinner'
import { Skeleton } from './skeleton'

type LoadingStateProps = { variant?: 'screen' | 'panel' | 'table' | 'cards'; label?: string }

export function LoadingState({ variant = 'panel', label = 'Loading' }: LoadingStateProps) {
  if (variant === 'screen') return <main className="ui-loading-screen" role="status" aria-label={label} aria-busy="true"><Spinner aria-hidden="true" /></main>
  if (variant === 'table') return <div className="ui-skeleton-table" role="status" aria-label={label} aria-busy="true"><div aria-hidden="true">{Array.from({ length: 5 }, (_, row) => <div className="ui-skeleton-row" key={row} style={{ marginBottom: row < 4 ? 16 : 0 }}>{Array.from({ length: 3 }, (_, column) => <Skeleton key={column} />)}</div>)}</div></div>
  if (variant === 'cards') return <div className="ui-skeleton-cards" role="status" aria-label={label} aria-busy="true">{Array.from({ length: 4 }, (_, index) => <div className="ui-skeleton-card" key={index} aria-hidden="true"><Skeleton /><Skeleton /><Skeleton /></div>)}</div>
  return <div className="ui-loading-panel" role="status" aria-label={label} aria-busy="true"><Spinner aria-hidden="true" /></div>
}
