import { useCallback, useEffect, useRef, useState } from 'react'
import { useToast } from '../components/Toast'
import type { DraftStatus } from './useDraftStatus'
import type { OpenVersion } from './useOpenVersion'

const LOOK_EVERY = 5 * 60_000

/** "Casey", "Casey and Sam", or "Casey and 2 others". */
export function nameList(people: string[]): string {
  if (people.length === 0) return 'Someone'
  if (people.length > 2) return `${people[0]} and ${people.length - 1} others`
  return people.join(' and ')
}

/** What the open draft is waiting for before published changes can come in. */
export type Waiting = { for: 'save' } | { for: 'choice'; by: string[] } | null

/** Keep the open draft up to date with what others publish. Only in the new look. */
export function useLiveUpdate({ version, status, flush }: { version: OpenVersion; status: DraftStatus; flush: () => Promise<void> }) {
  const { showToast } = useToast()
  const { rootPath, ownFolders } = version
  const { isMain, isDirty, pulls, refresh, refreshLive, reviewKnown, prStatus, publishedBranch } = status
  const on = ownFolders && !!rootPath && !isMain && !publishedBranch
  // Changing a draft in review would send it back for another approval, so then Atlas only looks for clashes.
  const apply = reviewKnown && !(prStatus.hasPR && prStatus.state === 'OPEN' && !prStatus.draft)
  const [found, setFound] = useState<{ folder: string; waiting: Waiting }>({ folder: '', waiting: null })
  const running = useRef(false)
  const again = useRef(false)
  const latest = useRef<() => Promise<void>>(async () => {})

  const bringIn = useCallback(async () => {
    if (!on) return
    if (running.current) { again.current = true; return }
    running.current = true
    try {
      await flush()   // so nothing just typed is written over what comes in
      const { update } = await window.api.drafts.bringIn(rootPath, apply)
      if (!update) return
      setFound({
        folder: rootPath,
        waiting: update.state === 'clash' ? { for: 'choice', by: update.by } : update.state === 'unsaved' ? { for: 'save' } : null,
      })
      if (update.state === 'updated') {
        showToast(`Your draft now includes what ${nameList(update.by)} published.`)
        await refresh()
      }
    } finally {
      running.current = false
      if (again.current) { again.current = false; void latest.current() }
    }
    // `flush` is a new function on every render and always means the open file.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, rootPath, apply, refresh, showToast])

  latest.current = bringIn

  // Look when a draft opens, when the Live Version was refreshed, and after a save.
  useEffect(() => { void bringIn() }, [bringIn, pulls, isDirty])

  const look = useRef(refreshLive)
  look.current = refreshLive
  useEffect(() => {
    if (!ownFolders) return
    const timer = setInterval(() => void look.current(), LOOK_EVERY)
    return () => clearInterval(timer)
  }, [ownFolders])

  return { waiting: on && found.folder === rootPath ? found.waiting : null, bringIn }
}
