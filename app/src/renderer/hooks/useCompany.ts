import { useCallback, useEffect, useRef, useState } from 'react'
import type { CompanyStatus, Membership, SyncProgress } from '../../shared/company/membership'
import { applyCompanySystems, getSystems } from '../utils/systemStore'

const UPDATE_EVERY = 10 * 60_000
const CHECK_AGAIN_EVERY = 60_000

/** Add what's ready to the sidebar, and take away systems the person no longer has. */
function applyProgress({ settings, systems }: SyncProgress): void {
  if (settings.state !== 'ready') return
  applyCompanySystems(systems.flatMap(s => s.folder ? [{ ...s, folder: s.folder }] : []), systems.map(s => s.id))
}

/** Where the person stands with their company, and the copies of its systems on this computer. */
export function useCompany() {
  const [status, setStatus] = useState<CompanyStatus | null>(null)
  const [progress, setProgress] = useState<SyncProgress | null>(null)
  // Someone who joined earlier goes straight in. Only a person who joins now sees the downloads.
  const [gettingReady, setGettingReady] = useState(false)
  const joined = status?.state === 'joined'

  const check = useCallback(async () => { setStatus(await window.api.company.status()) }, [])

  const sync = useCallback(async () => {
    const result = await window.api.company.sync(getSystems().map(s => s.folderPath).filter(Boolean))
    if (result.ok) setStatus({ state: 'joined', membership: result.membership })
    else if (result.reason !== 'failed') await check()
  }, [check])

  useEffect(() => { void check() }, [check])
  useEffect(() => window.api.company.onProgress(p => { setProgress(p); applyProgress(p) }), [])

  useEffect(() => {
    if (!joined) return
    void sync()
    const timer = setInterval(() => void sync(), UPDATE_EVERY)
    return () => clearInterval(timer)
  }, [joined, sync])

  // An admin may add them, fix the settings, or the connection may come back while this is open.
  const waiting = status?.state === 'none' || status?.state === 'broken' || status?.state === 'offline'
  useEffect(() => {
    if (!waiting) return
    const timer = setInterval(() => void check(), CHECK_AGAIN_EVERY)
    return () => clearInterval(timer)
  }, [waiting, check])

  const joining = useRef(false)
  const join = async (membership: Membership) => {
    if (joining.current) return
    joining.current = true
    try {
      if (!await window.api.company.join(membership.repo)) { await check(); return }
      setGettingReady(true)
      setStatus({ state: 'joined', membership })
    } finally { joining.current = false }
  }

  return { status, progress, gettingReady, check, join, sync, open: () => setGettingReady(false) }
}
