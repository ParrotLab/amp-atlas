import { useEffect, useState } from 'react'
import type { ServerCalls } from '../../shared/api/calls'
import type { DraftRead } from '../../shared/api/ask'
import { useServer, type Loaded } from './useServer'

const OFTEN = 2500

/** An answer Claude may still be working on. Asks again until it's done. */
export function useUntilDone<K extends 'chat' | 'draftRead' | 'reviewRead'>(call: K | null, args: Parameters<ServerCalls[K]>): Loaded<ReturnType<ServerCalls[K]>> {
  const [waiting, setWaiting] = useState(true)
  const loaded = useServer(call, args, waiting ? OFTEN : undefined)
  const { value, failure } = loaded
  const working = value ? value.working : !failure
  useEffect(() => setWaiting(working), [working])
  return loaded
}

/** Claude's read of a draft that's about to be sent. Null when there's no server, or nothing to read. */
export function useDraftRead(folder: string, title: string, ready: boolean): DraftRead | null {
  const [started, setStarted] = useState<DraftRead | null>(null)
  const [first] = useState({ folder, title })
  useEffect(() => {
    if (!ready) return
    let closed = false
    void (async () => {
      const { ok, changes } = await window.api.system.draftChanges(first.folder)
      if (closed || !ok || !changes) return
      const answer = await window.api.server.ask('startDraftRead', { ...changes, title: first.title })
      if (!closed && answer.ok) setStarted(answer.value)
    })().catch(() => {})
    return () => { closed = true }
  }, [ready, first])
  const { value } = useUntilDone(started ? 'draftRead' : null, [started?.id ?? ''])
  return value ?? started
}
