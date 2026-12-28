import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReviewerDetail } from '../components/PublishConfirmModal'
import { logCrumb } from '../utils/breadcrumb'
import { humanize } from '../utils/draftName'
import { DraftEntry, getDraft, getDrafts, listActive, registerDraft, touchDraft } from '../utils/draftStore'
import { isLive } from '../utils/openVersion'
import { getLastPull, relativeTime, setLastPull } from '../utils/pullStatus'
import type { OpenVersion } from './useOpenVersion'

export interface PrStatus {
  hasPR: boolean
  number?: number
  title?: string
  body?: string
  state?: string
  draft?: boolean
  canSkipApproval?: boolean
  reviewState?: 'in_review' | 'changes_requested' | 'approved'
  changesRequestedBy?: string[]
  reviewers?: string[]
  reviewDetails?: ReviewerDetail[]
}

const NO_CHANGES = { modified: new Set<string>(), added: new Set<string>(), deleted: new Set<string>() }

/**
 * Where a system stands right now: which version is open, what has changed in it, and how its
 * review is going. Reads only; the actions live in useDraftActions and useReviewActions.
 */
export function useDraftStatus(systemId: string | undefined, { home, rootPath, branch: opened }: Pick<OpenVersion, 'home' | 'rootPath' | 'branch'>) {
  const [changes, setChanges] = useState(NO_CHANGES)
  const [found, setFound] = useState({ folder: '', branch: '' })
  const [isDirty, setIsDirty] = useState(false)
  const [hasUnpublished, setHasUnpublished] = useState(false)
  const [lastSaved, setLastSaved] = useState('')
  const [caps, setCaps] = useState({ isGitRepo: true, connected: true })
  const [activeDrafts, setActiveDrafts] = useState<DraftEntry[]>([])
  const [prStatus, setPrStatus] = useState<PrStatus>({ hasPR: false })
  const [reviewOf, setReviewOf] = useState('')   // the draft GitHub last answered about
  const answered = useRef('')                     // the same, for reading while a request is under way
  const [publishedBranch, setPublishedBranch] = useState<string | null>(null)   // draft merged/published → show banner

  // Until the open folder has been looked at, go by what was asked for and not by the last folder.
  const branch = found.folder === rootPath ? found.branch : opened ?? ''
  const isMain = !branch || isLive(branch)
  const latestRoot = useRef(rootPath)
  latestRoot.current = rootPath

  // Snapshot the drafts known for this system BEFORE the git-status poll auto-registers
  // the current branch. Lets the connect-check tell a fresh external branch from a draft
  // the user is intentionally reopening.
  const connectRef = useRef<{ systemId?: string; known: Set<string>; checked: boolean }>({ known: new Set(), checked: false })
  if (systemId && connectRef.current.systemId !== systemId) {
    connectRef.current = { systemId, known: new Set(getDrafts(systemId).map(d => d.branch)), checked: false }
  }

  useEffect(() => {
    if (!rootPath) return
    window.api.system.capabilities(rootPath).then(r => {
      if (r.ok) setCaps({ isGitRepo: r.isGitRepo, connected: r.connected })
    })
  }, [rootPath])

  const refreshDrafts = useCallback(() => {
    if (systemId) setActiveDrafts(listActive(systemId))
  }, [systemId])
  useEffect(() => { refreshDrafts() }, [refreshDrafts, branch])

  const refresh = useCallback(async () => {
    if (!rootPath) return
    const result = await window.api.git.status(rootPath)
    if (latestRoot.current !== rootPath) return   // another version was opened meanwhile
    if (result.ok && result.status) {
      const cur = result.status.current
      const onMain = isLive(cur)
      setChanges({
        modified: new Set(result.status.modified),
        added: new Set(result.status.not_added),
        deleted: new Set(result.status.deleted),
      })
      setFound({ folder: rootPath, branch: cur || 'main' })
      setIsDirty(!result.status.isClean)

      // Is there anything to publish? (uncommitted edits OR committed-but-unpublished work)
      let hasWork = false
      if (!onMain) {
        const w = await window.api.git.hasUnpublishedWork(rootPath)
        hasWork = w.ok ? w.hasWork : true
        if (latestRoot.current !== rootPath) return
      }
      setHasUnpublished(hasWork)

      // Register the current draft so it appears in the app's draft list — but don't resurrect a
      // just-published branch we already removed from the store. Re-register only if we still
      // track it, or it has real unpublished work (a merged/published branch has neither).
      if (systemId && cur && !onMain && (getDraft(systemId, cur) || hasWork)) {
        registerDraft(systemId, cur, humanize(cur))
        touchDraft(systemId, cur)
        setActiveDrafts(listActive(systemId))
      }
    }

    // Last-saved (latest commit) time for the legible status line.
    const logResult = await window.api.git.log(rootPath, 1)
    if (logResult.ok && logResult.log && logResult.log[0]) {
      const mins = Math.floor((Date.now() - new Date(logResult.log[0].date).getTime()) / 60000)
      setLastSaved(mins < 1 ? 'just now' : mins < 60 ? `${mins} min ago` : `${Math.floor(mins / 60)}h ago`)
    }
  }, [rootPath, systemId])

  useEffect(() => {
    void refresh()
    // Poll every 3 seconds so edits show up quickly
    const interval = setInterval(refresh, 3000)
    return () => clearInterval(interval)
  }, [refresh])

  /** Forget the changes of the version being left, so they don't flash on the next one. */
  const clearChanges = () => { setChanges(NO_CHANGES); setIsDirty(false) }

  // Opening a system refreshes its Live Version from GitHub and records the pull time.
  const [pulls, setPulls] = useState(0)
  const pullLive = useCallback(async () => {
    if (!home) return false
    const r = await window.api.git.refreshMain(home)
    if (r.ok) { setLastPull(home, Date.now()); setPulls(n => n + 1) }
    return r.ok
  }, [home])
  useEffect(() => { void pullLive() }, [pullLive])
  const refreshLive = async () => { if (await pullLive()) void refresh() }
  const pulledAgo = home ? relativeTime(getLastPull(home), Date.now()) : ''

  // Re-fetchable so we can refresh it right after submitting for review (not just on branch change / reload).
  const refreshPr = useCallback(async () => {
    // Skip GitHub entirely unless this is a connected git repo on a draft — no needless calls
    // (or errors) for systems with no remote / not connected.
    if (!rootPath || !branch || isMain || !caps.isGitRepo || !caps.connected) { setPrStatus({ hasPR: false }); return }
    const { ok, hasPR, pr, unknown } = await window.api.git.prStatus(rootPath)
    if (!ok || latestRoot.current !== rootPath) return
    const draft = `${rootPath} ${branch}`
    if (unknown && answered.current === draft) return   // GitHub didn't answer, so go by what it said before
    answered.current = unknown ? '' : draft
    setReviewOf(answered.current)
    setPrStatus({
      hasPR,
      number: pr?.number,
      title: pr?.title,
      body: pr?.body,
      state: pr?.state,
      draft: pr?.draft,
      canSkipApproval: pr?.canSkipApproval,
      reviewState: pr?.reviewState,
      changesRequestedBy: pr?.changesRequestedBy,
      reviewers: pr?.reviewers,
      reviewDetails: pr?.reviewDetails,
    })
  }, [rootPath, branch, isMain, caps.isGitRepo, caps.connected])
  useEffect(() => { void refreshPr() }, [refreshPr])

  // If the current draft has been published (merged) — even from outside Atlas — flag it so we can
  // show a clear "this is live now, go back to the Live Version" banner. We DON'T silently switch or
  // delete the branch; the user clicks through (see goLiveAfterPublish). Checked immediately on
  // open (so it's obvious right away) and then every 30s.
  useEffect(() => {
    setPublishedBranch(null)
    if (!rootPath || isMain || !caps.isGitRepo || !caps.connected) return
    let cancelled = false
    const check = async () => {
      const result = await window.api.git.checkMerged(rootPath)
      if (!cancelled && result.ok && result.merged && result.branch) setPublishedBranch(result.branch)
    }
    void check()
    const interval = setInterval(check, 30000)
    return () => { cancelled = true; clearInterval(interval) }
  }, [rootPath, isMain, branch, caps.isGitRepo, caps.connected])

  // Opening a system whose folder is checked out on a non-main branch Atlas didn't create: instead
  // of force-switching to the Live Version (a checkout that fails on a dirty tree and surfaces scary
  // git errors), just adopt that branch as a draft and stay on it. Any non-main branch is a draft in
  // Atlas's model, so this is the clean happy path — no switch, no error, and it shows up as a draft.
  useEffect(() => {
    if (!rootPath || !systemId || connectRef.current.checked) return
    connectRef.current.checked = true
    ;(async () => {
      const st = await window.api.git.status(rootPath)
      const cur = st.ok && st.status ? st.status.current : ''
      if (!cur || isLive(cur)) return                  // on the Live Version — nothing to do
      if (connectRef.current.known.has(cur)) return    // reopening a known draft — stay on it
      logCrumb(`connected folder on branch "${cur}" — adopting it as a draft`)
      registerDraft(systemId, cur, humanize(cur)); touchDraft(systemId, cur); refreshDrafts()
    })()
  }, [rootPath, systemId, refreshDrafts])

  return {
    changes, branch, isMain, isDirty, hasUnpublished, lastSaved, caps, activeDrafts, prStatus, publishedBranch, pulls,
    reviewKnown: reviewOf === `${rootPath} ${branch}`,
    liveUpdatedLabel: pulledAgo ? `Updated ${pulledAgo}` : '',
    refresh, refreshPr, refreshDrafts, refreshLive, clearChanges,
    dismissPublished: () => setPublishedBranch(null),
  }
}

export type DraftStatus = ReturnType<typeof useDraftStatus>
