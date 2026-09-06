import { useRef, useState } from 'react'
import { message } from './school-api'
import { useSchool } from './school-state'
export function useAction() {
  const lock = useRef(false)
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  const { refresh } = useSchool()
  async function run(action: () => Promise<string | void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setNotice('')
    try { const result = await action(); setNotice(result || 'Saved.'); refresh() }
    catch (e) { setNotice(message(e)) }
    finally { lock.current = false; setBusy(false) }
  }
  return { busy, notice, run }
}
