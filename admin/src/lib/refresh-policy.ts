export function refreshDelay(realtimeConnected: boolean, failures: number) {
  const base = realtimeConnected ? 300000 : 30000
  return Math.min(300000, base * 2 ** Math.min(Math.max(failures, 0), 4))
}

export function isAccessFailure(error: unknown) {
  const failure = (error ?? {}) as { code?: string; status?: number }
  return failure.status === 401 || ['42501', 'PGRST301', 'PGRST302', 'PGRST303'].includes(failure.code ?? '')
}
