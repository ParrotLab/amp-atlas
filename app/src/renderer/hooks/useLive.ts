import { useEffect, useRef } from 'react'
import { useCompanyNow } from './useCompany'
import { serverChanged } from './useServer'

/** Several things often change at once, and one look covers them all. */
const TOGETHER = 400

/** Keep what's on screen up to date as things happen. Without this, pages still look every so often. */
export function useLive(): void {
  const sync = useRef<(() => Promise<void>) | undefined>(undefined)
  const now = useCompanyNow()
  useEffect(() => { sync.current = now?.sync })

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    let copies = false
    const stop = window.api.server.onLive((event, what) => {
      copies ||= event === 'changed' && (what === 'system' || what === 'settings')
      timer ??= setTimeout(() => {
        timer = undefined
        serverChanged()
        if (copies) void sync.current?.()
        copies = false
      }, TOGETHER)
    })
    return () => { clearTimeout(timer); stop() }
  }, [])

  // The server's address is in the company's settings, so a look at those can be what makes this possible.
  const updatedAt = now?.updatedAt
  useEffect(() => { void window.api.server.listen() }, [updatedAt])
}
