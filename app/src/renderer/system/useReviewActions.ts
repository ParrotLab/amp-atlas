import { useState } from 'react'
import { useToast } from '../components/Toast'
import { logCrumb } from '../utils/breadcrumb'
import { humanize } from '../utils/draftName'
import { removeDraft } from '../utils/draftStore'
import type { DraftStatus } from './useDraftStatus'
import type { OpenVersion } from './useOpenVersion'
import type { Tabs } from './useTabs'

interface Options {
  systemId: string | undefined
  version: OpenVersion
  status: DraftStatus
  tabs: Tabs
  /** Show the choices when the same part changed in both. The old look sends people to GitHub. */
  onClash: () => void
}

/** Sending a draft for review, pulling it back, and publishing it to the Live Version. */
export function useReviewActions({ systemId, version, status, tabs, onClash }: Options) {
  const { home, rootPath } = version
  const { showToast } = useToast()
  const { prStatus, isMain, branch } = status
  // Edits that overlap with the Live Version, and where to sort them out.
  const [conflict, setConflict] = useState<{ files: string[]; prUrl: string | null } | null>(null)

  /** Go back to the Live Version and let go of a published draft (the ONLY place a branch is deleted). */
  const retire = async (published: string | null) => {
    const live = await version.open('main')
    if (live.folder !== rootPath) tabs.clear()
    if (published) {
      const gone = await window.api.git.deleteBranch(home, published).catch(() => null)   // best-effort
      if (gone?.unsaved) showToast(gone.error ?? '')
      else if (systemId) removeDraft(systemId, published)
    }
    status.refreshDrafts()
    if (version.ownFolders) await status.refreshLive()   // so what was just published is there to see
    if (live.folder !== rootPath) return
    await status.refresh()
    await tabs.restore('main')
  }

  // User clicked "Go to the Live Version" on the published-draft banner.
  const goLiveAfterPublish = async () => {
    if (!rootPath) return
    const published = status.publishedBranch
    status.dismissPublished()
    logCrumb(`published draft "${humanize(published || '')}" → returned to the Live Version`)
    await retire(published)
  }

  // Publish an approved draft straight from the editor (via the more-actions menu). Returns the
  // outcome for the modal.
  const publishApproved = async (): Promise<{ ok: boolean; error?: string }> => {
    if (!rootPath || !prStatus.number) return { ok: false, error: 'No open review to publish.' }
    logCrumb(`published draft "${humanize(branch)}" (#${prStatus.number}) from the editor`)
    const r = await window.api.git.mergePR(rootPath, prStatus.number)
    if (r.ok) await retire(branch)
    return r
  }

  // Same-line clash. Push the draft and open (or reuse) its PR so the overlap can be
  // resolved in GitHub's web editor, then point the user there.
  const showConflict = async (files: string[], title: string, description: string, reviewers: string[]) => {
    let prUrl: string | null = null
    const pushed = await window.api.git.publish(rootPath)
    if (pushed.ok && !isMain) {
      const created = await window.api.git.createPR(rootPath, title, description, reviewers)
      if (created.ok && created.url) prUrl = created.url
      else {
        const st = await window.api.git.prStatus(rootPath)   // PR already existed — get its URL
        if (st.ok && st.hasPR && st.pr?.url) prUrl = st.pr.url
      }
      await status.refreshPr()
    }
    setConflict({ files, prUrl })
  }

  // Returns true on success; false (with a toast) on failure, so the modal knows
  // whether to show the success state or return to the form.
  const submit = async (title: string, description: string, reviewers: string[]): Promise<boolean> => {
    if (!rootPath) return false

    // First commit any uncommitted changes
    const now = await window.api.git.status(rootPath)
    if (now.ok && now.status && !now.status.isClean) await window.api.git.save(rootPath, title)

    // Bring the draft up to date with the Live Version before pushing.
    const update = await window.api.git.updateFromLive(rootPath)
    if (!update.ok && version.ownFolders) { onClash(); return false }
    if (!update.ok) {
      await showConflict(update.files, title, description, reviewers)
      return false
    }

    const pushResult = await window.api.git.publish(rootPath)
    if (!pushResult.ok) {
      showToast(version.ownFolders && pushResult.error ? pushResult.error : "Couldn't submit — check your connection.", {
        label: 'Retry',
        onClick: () => { void submit(title, description, reviewers) },
      })
      return false
    }

    // OPEN PR → update body + re-request reviewers ("Add to review"). A closed-not-merged
    // PR is done, so a resubmit starts a fresh review (create a new PR).
    if (!isMain) {
      if (prStatus.hasPR && prStatus.number && prStatus.state === 'OPEN') {
        logCrumb(`added changes to review #${prStatus.number} ("${title}")`)
        const upd = await window.api.git.updatePR(rootPath, prStatus.number, title, description, reviewers)
        if (!upd.ok) { showToast("Couldn't update the review — try again."); return false }
        // If it had been pulled back to draft, re-submitting makes it ready for review again.
        if (prStatus.draft) await window.api.git.markPrReady(rootPath, prStatus.number)
      } else {
        logCrumb(`submitted "${title}" for review`)
        const created = await window.api.git.createPR(rootPath, title, description, reviewers)
        if (!created.ok && !created.alreadyExists) { showToast("Couldn't submit for review — try again."); return false }
      }
    }

    await status.refresh()
    await status.refreshPr()   // reflect the new/updated PR (In Review tag) without a reload
    return true
  }

  // "Pull back to draft": claw back a submitted PR so the author can keep working, then re-submit
  // to request review again (the re-submit path marks it ready via markPrReady).
  const pullBack = async () => {
    if (!rootPath || !prStatus.number) return
    const r = await window.api.git.convertPrToDraft(rootPath, prStatus.number)
    if (!r.ok) { showToast("Couldn't pull it back to draft — try again."); return }
    showToast('Pulled back to draft — out of review until you resubmit.')
    await status.refreshPr()
  }

  return { submit, pullBack, publishApproved, goLiveAfterPublish, conflict, dismissConflict: () => setConflict(null) }
}

export type ReviewActions = ReturnType<typeof useReviewActions>
