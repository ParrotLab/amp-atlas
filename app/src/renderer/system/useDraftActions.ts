import { useState } from 'react'
import { useToast } from '../components/Toast'
import { logCrumb } from '../utils/breadcrumb'
import { humanize } from '../utils/draftName'
import { registerDraft, setDraftState, touchDraft } from '../utils/draftStore'
import type { AskToConfirm } from './useConfirm'
import type { DraftStatus } from './useDraftStatus'
import type { Tabs } from './useTabs'

interface Options {
  systemId: string | undefined
  rootPath: string
  status: DraftStatus
  tabs: Tabs
  ask: AskToConfirm
  /** Rebuild the file tree from scratch, because the files under it are another version's now. */
  resetTree: () => void
}

/** Saving, discarding, and moving between the Live Version and drafts. */
export function useDraftActions({ systemId, rootPath, status, tabs, ask, resetTree }: Options) {
  const { showToast } = useToast()
  // An action waiting for the user to save or discard their edits first.
  const [pending, setPending] = useState<null | (() => Promise<void>)>(null)

  // "Save" = git add + commit. File edits are already written to disk by the editor's autosave.
  const save = async () => {
    if (!rootPath) return
    const message = `Updated ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} at ${new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`
    const result = await window.api.git.save(rootPath, message)
    if (result.ok) {
      logCrumb(`saved changes on "${humanize(status.branch)}"`)
      await status.refresh()
    }
  }

  // "Discard" = revert all uncommitted changes on disk
  const doDiscard = async () => {
    const result = await window.api.git.discard(rootPath)
    if (!result.ok) return
    tabs.reloadSelected()
    await status.refresh()
    resetTree()
  }
  const discard = () => {
    if (!rootPath) return
    ask({
      title: 'Discard all changes?',
      message: 'This reverts every edit since your last save. This can’t be undone.',
      confirmLabel: 'Discard changes',
      danger: true,
      onConfirm: doDiscard,
    })
  }

  // Run `action`, but if there are unsaved edits in a draft, prompt Save/Discard first.
  const guarded = (action: () => Promise<void>) => {
    if (status.isDirty && !status.isMain) setPending(() => action)
    else void action()
  }
  const resolvePending = async (mode: 'save' | 'discard' | 'cancel') => {
    const action = pending
    setPending(null)
    if (!action || mode === 'cancel') return
    if (mode === 'save') {
      await window.api.git.save(rootPath, `Updated ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`)
    } else {
      await window.api.git.discard(rootPath)
    }
    await action()
  }

  const doSwitch = async (branchName: string) => {
    if (!rootPath) return
    // Remember the tabs open on the branch we're leaving, so they come back when we return to it.
    tabs.remember()
    status.clearChanges()
    tabs.clear()
    const result = await window.api.git.switchBranch(rootPath, branchName)
    if (!result.ok) {
      showToast(`Couldn't switch: ${result.error}`)
      await status.refresh()
      return
    }
    const onMain = branchName === 'main' || branchName === 'master'
    logCrumb(onMain ? 'switched to Live Version' : `switched to draft "${humanize(branchName)}"`)
    if (systemId && !onMain) {
      registerDraft(systemId, branchName, humanize(branchName))
      touchDraft(systemId, branchName)
    }
    await new Promise(r => setTimeout(r, 500))
    await status.refresh()
    resetTree()
    status.refreshDrafts()
    await tabs.restore(branchName)   // reopen the tabs last used on the branch we switched to
  }
  const switchTo = (branchName: string) => guarded(() => doSwitch(branchName))

  // Archive = mark archived in the registry (keep the branch); switch off it first if current.
  const doArchive = (branchName: string) => guarded(async () => {
    if (!systemId) return
    if (status.branch === branchName) await doSwitch('main')
    setDraftState(systemId, branchName, 'archived')
    status.refreshDrafts()
    showToast(`Archived "${humanize(branchName)}".`)
  })
  const archive = (branchName: string) => ask({
    title: 'Archive this draft?',
    message: `“${humanize(branchName)}” will move out of your drafts and won’t be editable in Atlas anymore. Nothing is deleted — it stays on your computer, and you can add it back anytime from “Add existing work…”.`,
    confirmLabel: 'Archive',
    danger: true,
    onConfirm: () => doArchive(branchName),
  })

  const doCreate = async (name: string) => {
    if (!rootPath) return
    const result = await window.api.git.createDraft(rootPath, name)
    if (!result.ok || !result.branch) { showToast(`Couldn't create draft: ${result.error}`); return }
    logCrumb(`created draft "${name.trim()}"`)
    // Store the user's original name (keeps capitalization); keep tabs open so they
    // can continue right where they were on the Live Version.
    if (systemId) registerDraft(systemId, result.branch, name.trim())
    resetTree()
    await status.refresh()
    status.refreshDrafts()
    if (result.pulled === false) showToast("Draft created from your local Live Version (offline — couldn't pull latest).")
  }
  const create = async (name: string) => guarded(() => doCreate(name))

  /** Move edits made directly on the Live Version into a new draft. */
  const createFromChanges = async (name: string) => {
    if (!rootPath) return
    const result = await window.api.git.createDraftFromChanges(rootPath, name)
    if (!result.ok || !result.branch) { showToast(`Couldn't move changes into a draft: ${result.error}`); return }
    if (systemId) registerDraft(systemId, result.branch, humanize(result.branch))
    tabs.clear()
    resetTree()
    await status.refresh()
    status.refreshDrafts()
  }

  return { save, discard, switchTo, archive, create, createFromChanges, isWaiting: !!pending, resolvePending }
}

export type DraftActions = ReturnType<typeof useDraftActions>
