import { shell } from 'electron'
import { join } from 'path'
import { allowedFolders } from '../allowedFolders'
import { atlasHome } from '../atlasHome'
import {
  createDraft, deletePublishedDraft, listDraftFolders, moveChangesToDraft, openDraft, openLive, putDraftAway,
  UnsavedDraftError, type DraftFolderOptions,
} from '../draftFolders'
import { openRepo } from '../git'
import type { ClashChoice } from '../../shared/drafts/liveUpdate'
import { bringIn, ChangedAgainError, readClash, settleClash } from '../liveUpdates'
import { createDraftFromMain, createDraftFromChanges, switchDraft, listAdoptableBranches, updateFromLive, refreshMain } from '../draftOps'
import { prepareRemoteAuth } from '../gitAuth'
import { clearStaleIndexLock } from '../gitLock'
import { logError } from '../logger'
import { hasUnpublishedWork, resyncFromLive } from '../resync'
import { tokenStore } from '../tokenStore'
import { safeBranch } from '../trust'
import { makeSafeToSend } from '../submitCheck'
import { handleSystem } from './handle'
import { plainError } from '../plainError'

const draftFolderOptions = (): DraftFolderOptions => ({
  drafts: join(atlasHome(), 'Drafts'),
  token: tokenStore().getToken() ?? undefined,
  trash: (folder) => shell.trashItem(folder),
})

/** Drafts in folders of their own. Each folder is allowed as Atlas hands it out. */
function registerDraftFolderHandlers(): void {
  const answer = async <T extends object>(name: string, work: () => Promise<T>) => {
    try { return { ok: true, ...(await work()) } }
    catch (error) { logError(name, error); return { ok: false, error: plainError(error) } }
  }
  const allow = (folder: string): string => { allowedFolders().add(folder); return folder }

  handleSystem('drafts:list', (system) => answer('listDrafts', async () => {
    const folders = await listDraftFolders(system)
    folders.forEach(d => allow(d.folder))
    return { folders }
  }))

  handleSystem('drafts:open', (system, branch: string) => answer('openDraft', async () => {
    const live = branch === 'main' || branch === 'master'
    return { folder: allow(live ? await openLive(system, draftFolderOptions()) : await openDraft(system, safeBranch(branch), draftFolderOptions())) }
  }))

  handleSystem('drafts:create', (system, name: string) => answer('createDraft', async () => {
    const draft = await createDraft(system, name, draftFolderOptions())
    allow(draft.folder)
    return draft
  }))

  handleSystem('drafts:moveChanges', (system, name: string) => answer('moveChanges', async () => {
    const draft = await moveChangesToDraft(system, name, draftFolderOptions())
    allow(draft.folder)
    return draft
  }))

  handleSystem('drafts:putAway', (system, branch: string) => answer('putAway', async () => {
    await putDraftAway(system, safeBranch(branch), draftFolderOptions())
    return {}
  }))

  // These take the draft's own folder.
  handleSystem('drafts:bringIn', (folder, apply: boolean) => answer('bringIn', async () => ({ update: await bringIn(folder, apply === true) })))
  handleSystem('drafts:clash', (folder) => answer('readClash', async () => ({ clash: await readClash(folder) })))
  handleSystem('drafts:settle', async (folder, versions: { live: string; draft: string }, choices: ClashChoice[]) => {
    try { await settleClash(folder, versions, choices); return { ok: true } }
    catch (error) {
      logError('settleClash', error)
      return { ok: false, changedAgain: error instanceof ChangedAgainError, error: plainError(error) }
    }
  })
}

/** Drafts and the Live Version, on this computer and in sync with GitHub. */
export function registerDraftHandlers(): void {
  registerDraftFolderHandlers()
  handleSystem('git:status', async (repoPath) => {
    try {
      const git = openRepo(repoPath)
      const isRepo = await git.checkIsRepo()
      if (!isRepo) return { ok: false, error: 'This folder isn’t connected to your company.' }

      const status = await git.status()
      return {
        ok: true,
        status: {
          current: status.current,
          tracking: status.tracking,
          ahead: status.ahead,
          behind: status.behind,
          staged: status.staged,
          modified: status.modified,
          not_added: status.not_added,
          deleted: status.deleted,
          renamed: status.renamed.map(r => ({ from: r.from, to: r.to })),
          conflicted: status.conflicted,
          isClean: status.isClean()
        }
      }
    } catch (error) {
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:branches', async (repoPath) => {
    try {
      const git = openRepo(repoPath)
      const isRepo = await git.checkIsRepo()
      if (!isRepo) return { ok: false, error: 'This folder isn’t connected to your company.' }

      const branches = await git.branch()
      return {
        ok: true,
        branches: {
          current: branches.current,
          all: branches.all,
          branches: Object.fromEntries(
            Object.entries(branches.branches).map(([name, info]) => [
              name,
              { name: info.name, current: info.current, label: info.label }
            ])
          )
        }
      }
    } catch (error) {
      logError('git:branches', error)
      return { ok: false, error: plainError(error) }
    }
  })

  // Get commits in the current branch that aren't in main (i.e. what this draft adds)
  handleSystem('git:draftChanges', async (repoPath) => {
    try {
      const git = openRepo(repoPath)
      const status = await git.status()
      const currentBranch = status.current
      if (!currentBranch) return { ok: false, error: 'Open a draft first.' }
      if (currentBranch === 'main' || currentBranch === 'master') {
        return { ok: true, commits: [], filesChanged: [] }
      }

      // Find the base branch (main or master)
      const branches = await git.branch()
      const baseBranch = branches.all.includes('main') ? 'main' : branches.all.includes('master') ? 'master' : null
      if (!baseBranch) return { ok: true, commits: [], filesChanged: [] }

      // Get commits in current branch that aren't in base, excluding merge commits
      const log = await git.log({ from: baseBranch, to: currentBranch, '--no-merges': null })
      const commits = log.all
        .map(entry => ({
          hash: entry.hash.substring(0, 8),
          date: entry.date,
          message: entry.message,
          author_name: entry.author_name
        }))

      // Get files changed between base and current
      let filesChanged: string[] = []
      try {
        const diff = await git.diff(['--name-only', `${baseBranch}...${currentBranch}`])
        filesChanged = diff.split('\n').filter(Boolean)
      } catch { /* ignore */ }

      return { ok: true, commits, filesChanged }
    } catch (error) {
      logError('git:draftChanges', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:log', async (repoPath, maxCount: number = 20) => {
    try {
      const git = openRepo(repoPath)
      const isRepo = await git.checkIsRepo()
      if (!isRepo) return { ok: false, error: 'This folder isn’t connected to your company.' }

      const log = await git.log({ maxCount })
      return {
        ok: true,
        log: log.all.map(entry => ({
          hash: entry.hash.substring(0, 8),
          date: entry.date,
          message: entry.message,
          author_name: entry.author_name
        }))
      }
    } catch (error) {
      logError('git:log', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:save', async (repoPath, message: string) => {
    try {
      await clearStaleIndexLock(repoPath)
      const git = openRepo(repoPath)
      await git.add('-A')
      const result = await git.commit(message)
      return { ok: true, summary: { changes: result.summary.changes, insertions: result.summary.insertions, deletions: result.summary.deletions } }
    } catch (error) {
      logError('git:save', error)
      return { ok: false, error: plainError(error) }
    }
  })

  // Publish = push the current branch, authenticated with the OAuth token via http.extraheader.
  handleSystem('git:publish', async (repoPath) => {
    try {
      const git = openRepo(repoPath)
      const branch = (await git.status()).current
      if (!branch) return { ok: false, error: 'Open a draft first.' }
      const token = tokenStore().getToken()
      if (!token) return { ok: false, error: 'You’re signed out. Sign in again from Settings.' }
      await makeSafeToSend(repoPath, branch)
      const auth = await prepareRemoteAuth(git, token)
      await git.raw([...auth, 'push', 'origin', branch, '--set-upstream'])
      return { ok: true }
    } catch (error) {
      logError('publish', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:createDraft', async (repoPath, draftName: string) => {
    try {
      const { branch, pulled } = await createDraftFromMain(repoPath, draftName, tokenStore().getToken() ?? undefined)
      return { ok: true, branch, pulled }
    } catch (error) {
      logError('git:createDraft', error)
      return { ok: false, error: plainError(error) }
    }
  })

  // Plain checkout — the renderer resolves any unsaved edits (Save-or-Discard) first; no silent stash.
  handleSystem('git:switchBranch', async (repoPath, branch: string) => {
    try {
      await switchDraft(repoPath, safeBranch(branch))
      return { ok: true, branch }
    } catch (error) {
      logError('git:switchBranch', error)
      return { ok: false, error: plainError(error) }
    }
  })

  // Move uncommitted edits made on the Live Version into a new draft (Flow 2).
  handleSystem('git:createDraftFromChanges', async (repoPath, draftName: string) => {
    try {
      const { branch } = await createDraftFromChanges(repoPath, draftName)
      return { ok: true, branch }
    } catch (error) {
      logError('git:createDraftFromChanges', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:refreshMain', async (repoPath) => {
    try { return { ok: true, ...(await refreshMain(repoPath, tokenStore().getToken() ?? undefined)) } }
    catch (error) { logError('refreshMain', error); return { ok: false, updated: false } }
  })

  handleSystem('git:updateFromLive', async (repoPath) => {
    try {
      return await updateFromLive(repoPath, tokenStore().getToken() ?? undefined)
    } catch (error) {
      // An unexpected failure must not block publishing — treat as "nothing to update".
      logError('updateFromLive', error)
      return { ok: true, updated: false }
    }
  })

  // Branches the app could adopt as drafts (local + origin/*), excluding main/master.
  handleSystem('git:listAdoptableBranches', async (repoPath) => {
    try {
      return { ok: true, branches: await listAdoptableBranches(repoPath) }
    } catch (error) {
      logError('git:listAdoptableBranches', error)
      return { ok: false, error: plainError(error), branches: [] }
    }
  })

  handleSystem('git:deleteBranch', async (repoPath, branch: string) => {
    try {
      if (await deletePublishedDraft(repoPath, safeBranch(branch), draftFolderOptions())) return { ok: true }
      const git = openRepo(repoPath)
      const status = await git.status()

      // Can't delete the current branch — switch to main first
      if (status.current === branch) {
        const branches = await git.branch()
        const mainBranch = branches.all.includes('main') ? 'main' : branches.all.includes('master') ? 'master' : null
        if (!mainBranch) return { ok: false, error: 'This system has no Live Version yet.' }
        await git.checkout(mainBranch)
      }

      // Force delete since the branch may not be fully merged
      await git.branch(['-D', safeBranch(branch)])
      return { ok: true }
    } catch (error) {
      if (error instanceof UnsavedDraftError) return { ok: false, unsaved: true, error: error.message }
      logError('git:deleteBranch', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:discard', async (repoPath) => {
    try {
      const git = openRepo(repoPath)
      await git.checkout(['.'])
      await git.clean('f', ['-d'])
      return { ok: true }
    } catch (error) {
      logError('git:discard', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:hasUnpublishedWork', async (repoPath) => {
    try { return { ok: true, hasWork: await hasUnpublishedWork(repoPath) } }
    catch (error) { logError('resync', error); return { ok: false, hasWork: false, error: plainError(error) } }
  })

  handleSystem('git:resyncFromLive', async (repoPath) => {
    try { await resyncFromLive(repoPath, tokenStore().getToken() ?? undefined); return { ok: true } }
    catch (error) { logError('resync', error); return { ok: false, error: plainError(error) } }
  })

  // Probe what this system can do: is it a git repo, and is GitHub connected (token present)?
  handleSystem('system:capabilities', async (repoPath) => {
    let isGitRepo = false
    try { isGitRepo = await openRepo(repoPath).checkIsRepo() } catch { isGitRepo = false }
    return { ok: true, isGitRepo, connected: tokenStore().getToken() !== null }
  })
}
