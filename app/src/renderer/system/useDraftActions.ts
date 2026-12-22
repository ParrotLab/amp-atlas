import { useState } from 'react'
import { useToast } from '../components/Toast'
import { logCrumb } from '../utils/breadcrumb'
import { humanize } from '../utils/draftName'
import { registerDraft, setDraftState, touchDraft } from '../utils/draftStore'
import { isLive } from '../utils/openVersion'
import type { AskToConfirm } from './useConfirm'
import type { DraftStatus } from './useDraftStatus'
import type { OpenVersion } from './useOpenVersion'
import type { Tabs } from './useTabs'

interface Options {
  systemId: string | undefined
  version: OpenVersion
  status: DraftStatus
  tabs: Tabs
  ask: AskToConfirm
  /** Write what was just typed to disk. */
  flush: () => Promise<void>
  /** Rebuild the file tree from scratch, because the files under it are another version's now. */
  resetTree: () => void
}

/** `folder` is set when the draft got a folder of its own. */
interface NewDraft { ok: boolean; error?: string; branch?: string; folder?: string; pulled?: boolean }

/** Saving, discarding, and moving between the Live Version and drafts. */
export function useDraftActions({ systemId, version, status, tabs, ask, flush, resetTree }: Options) {
  const { home, rootPath, ownFolders } = version
  const { showToast } = useToast()
  // An action waiting for the user to save or discard their edits first.
  const [pending, setPending] = useState<null | (() => Promise<void>)>(null)

  // "Save" = git add + commit. File edits are already written to disk by the editor's autosave.
  const save = async () => {
    if (!rootPath) return
    await flush()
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

  // Run `action`, but if there are unsaved edits in a draft, prompt Save/Discard first. A draft in
  // its own folder keeps its unsaved edits, so there is nothing to ask.
  const guarded = (action: () => Promise<void>) => {
    if (status.isDirty && !status.isMain && !ownFolders) setPending(() => action)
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

  const doSwitch = async (branchName: string): Promise<boolean> => {
    if (!rootPath) return false
    await flush()
    // Remember the tabs open on the branch we're leaving, so they come back when we return to it.
    tabs.remember()
    status.clearChanges()
    tabs.clear()
    const result = await version.open(branchName)
    if (!result.ok) {
      showToast(`Couldn’t open that version. ${result.error}`)
      await status.refresh()
      if (ownFolders) await tabs.restore(status.branch)
      return false
    }
    const onMain = isLive(branchName)
    logCrumb(onMain ? 'switched to Live Version' : `switched to draft "${humanize(branchName)}"`)
    if (systemId && !onMain) {
      registerDraft(systemId, branchName, humanize(branchName))
      touchDraft(systemId, branchName)
    }
    status.refreshDrafts()
    if (result.folder !== rootPath) return true   // the screen follows to the other folder by itself
    await new Promise(r => setTimeout(r, 500))
    await status.refresh()
    resetTree()
    await tabs.restore(branchName)   // reopen the tabs last used on the branch we switched to
    return true
  }
  const switchTo = (branchName: string) => guarded(async () => { await doSwitch(branchName) })

  // Archive = mark archived in the registry (keep the branch); switch off it first if current.
  const doArchive = (branchName: string) => guarded(async () => {
    if (!systemId) return
    if (status.branch === branchName && !await doSwitch('main')) return
    if (ownFolders) {
      const away = await window.api.drafts.putAway(home, branchName)
      if (!away.ok) { showToast(`Couldn’t archive the draft. ${away.error}`); return }
    }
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

  // Show a draft that just got its own folder, with the same files open.
  const showNew = (branch: string, folder: string, alsoOpen?: string) => {
    tabs.carryTo(branch, alsoOpen)
    status.clearChanges()
    tabs.clear()
    version.show(branch, folder)
  }

  const doCreate = async (name: string) => {
    if (!rootPath) return
    await flush()
    const result: NewDraft = ownFolders ? await window.api.drafts.create(home, name) : await window.api.git.createDraft(rootPath, name)
    if (!result.ok || !result.branch) { showToast(`Couldn’t create the draft. ${result.error}`); return }
    logCrumb(`created draft "${name.trim()}"`)
    // Store the user's original name (keeps capitalization); keep tabs open so they
    // can continue right where they were on the Live Version.
    if (systemId) registerDraft(systemId, result.branch, name.trim())
    if (result.folder) showNew(result.branch, result.folder)
    resetTree()
    if (!result.folder) await status.refresh()
    status.refreshDrafts()
    if (result.pulled === false) showToast('Draft created. Atlas couldn’t check for newer published changes first.')
  }
  const create = async (name: string) => guarded(() => doCreate(name))

  /**
   * Create a draft in its own folder that already has something in it. `fill` writes the files and
   * says which one to open. Resolves to the draft's folder, or null when there is no draft.
   */
  const createWith = async (name: string, fill: (folder: string) => Promise<string | null>): Promise<string | null> => {
    await flush()
    const result: NewDraft = await window.api.drafts.create(home, name)
    if (!result.ok || !result.branch || !result.folder) { showToast(`Couldn’t create the draft. ${result.error}`); return null }
    logCrumb(`created draft "${name}"`)
    if (systemId) registerDraft(systemId, result.branch, name)
    const file = await fill(result.folder)
    showNew(result.branch, result.folder, file ? `${rootPath}/${file}` : undefined)
    resetTree()
    status.refreshDrafts()
    return result.folder
  }

  /** Move edits made directly on the Live Version into a new draft. */
  const createFromChanges = async (name: string) => {
    if (!rootPath) return
    const result: NewDraft = ownFolders ? await window.api.drafts.moveChanges(home, name) : await window.api.git.createDraftFromChanges(rootPath, name)
    if (!result.ok || !result.branch) { showToast(`Couldn’t move your changes into a draft. ${result.error}`); return }
    if (systemId) registerDraft(systemId, result.branch, humanize(result.branch))
    if (result.folder) showNew(result.branch, result.folder)
    else tabs.clear()
    resetTree()
    if (!result.folder) await status.refresh()
    status.refreshDrafts()
  }

  return { save, discard, switchTo, archive, create, createWith, createFromChanges, isWaiting: !!pending, resolvePending }
}

export type DraftActions = ReturnType<typeof useDraftActions>
