import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { CompanyStatus, Membership, SyncProgress } from '../../shared/company/membership'
import { applyCompanySystems, getSystems } from '../utils/systemStore'

const UPDATE_EVERY = 10 * 60_000
const CHECK_AGAIN_EVERY = 60_000

/** Add what's ready to the sidebar, and take away systems the person no longer has. */
function applyProgress({ settings, systems }: SyncProgress): void {
  if (settings.state !== 'ready') return
  applyCompanySystems(systems.flatMap(s => s.folder ? [{ ...s, folder: s.folder }] : []), systems.map(s => s.id))
}

/** What the pages can say about the company once someone is in. */
export interface CompanyNow {
  membership: Membership
  progress: SyncProgress | null
  updating: boolean
  /** When the copies on this computer were last checked, if they were since Atlas opened. */
  updatedAt: Date | null
  sync: () => Promise<void>
}
export const CompanyContext = createContext<CompanyNow | null>(null)
/** Null outside the company's screens. */
export const useCompanyNow = (): CompanyNow | null => useContext(CompanyContext)

/** Where the person stands with their company, and the copies of its systems on this computer. */
export function useCompany() {
  const [status, setStatus] = useState<CompanyStatus | null>(null)
  const [progress, setProgress] = useState<SyncProgress | null>(null)
  // Someone who joined earlier goes straight in. Only a person who joins now sees the downloads.
  const [gettingReady, setGettingReady] = useState(false)
  const [updating, setUpdating] = useState(false)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [failed, setFailed] = useState<{ error: unknown } | null>(null)
  // Thrown while drawing, so the person sees it instead of a page that never comes.
  if (failed) throw failed.error
  const joined = status?.state === 'joined'

  const check = useCallback(async () => {
    try { setStatus(await window.api.company.status()) } catch (error) { setFailed({ error }) }
  }, [])

  const sync = useCallback(async () => {
    setUpdating(true)
    try {
      const result = await window.api.company.sync(getSystems().map(s => s.folderPath).filter(Boolean))
      if (result.ok) { setStatus({ state: 'joined', membership: result.membership }); setUpdatedAt(new Date()) }
      else if (result.reason !== 'failed') await check()
    } finally { setUpdating(false) }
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

  return { status, progress, gettingReady, updating, updatedAt, check, join, sync, open: () => setGettingReady(false) }
}
