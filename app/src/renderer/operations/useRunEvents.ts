import { useEffect, useRef, useState } from 'react'
import type { RunEvent } from '../../shared/api/types'

const FULL = 500 // the most the server gives at once
const EVERY = 5_000

/** Everything that happened in a run. While it's going, only what's new is asked for. */
export function useRunEvents(run: string | null, going: boolean): { events: RunEvent[] | null; error: string | null } {
  const [got, setGot] = useState<{ run: string; events: RunEvent[]; error: string | null } | null>(null)
  const have = useRef<{ run: string | null; events: RunEvent[] }>({ run: null, events: [] })

  useEffect(() => {
    if (!run) return
    let stopped = false
    let reading = false
    if (have.current.run !== run) have.current = { run, events: [] }
    const read = async () => {
      if (reading) return
      reading = true
      try {
        for (;;) {
          const answer = await window.api.server.ask('runEvents', run, have.current.events.at(-1)?.position ?? -1)
          if (stopped) return
          if (!answer.ok) { setGot({ run, events: have.current.events, error: answer.error }); return }
          have.current.events = [...have.current.events, ...answer.value]
          if (answer.value.length < FULL) break
        }
        setGot({ run, events: have.current.events, error: null })
      } finally { reading = false }
    }
    // Once more after it ends too, for the last things it did.
    void read()
    const timer = going ? setInterval(() => { if (!document.hidden) void read() }, EVERY) : undefined
    return () => { stopped = true; clearInterval(timer) }
  }, [run, going])

  const current = got?.run === run ? got : null
  return { events: current && (current.events.length || !current.error) ? current.events : null, error: current?.error ?? null }
}
