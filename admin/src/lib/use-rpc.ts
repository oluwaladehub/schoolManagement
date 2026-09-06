import { useEffect, useState } from 'react'
import { message, rpc, type RpcContract } from './school-api'
import { useSchool } from './school-state'
export function useRpc<K extends keyof RpcContract>(name: K, args: RpcContract[K]['args'], enabled = true) {
  const { revision } = useSchool()
  const key = JSON.stringify(args)
  const [snapshot, setSnapshot] = useState<{ key: string; data: RpcContract[K]['result']; at: Date } | null>(null)
  const [failure, setFailure] = useState<{ key: string; error: string } | null>(null)
  useEffect(() => {
    if (!enabled) return
    let alive = true
    void rpc(name, JSON.parse(key)).then(data => { if (alive) { setSnapshot({ key, data, at: new Date() }); setFailure(null) } }).catch(e => { if (alive) setFailure({ key, error: message(e) }) })
    return () => { alive = false }
  }, [name, key, revision, enabled])
  return { data: enabled && snapshot?.key === key ? snapshot.data : null, updated: snapshot?.at, error: failure?.key === key ? failure.error : '' }
}
