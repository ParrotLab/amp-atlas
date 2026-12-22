import { existsSync, mkdirSync, realpathSync } from 'fs'
import { basename, join, relative } from 'path'
import { baseName, refreshMain, slugifyDraft } from './draftOps'
import { openRepo } from './git'
import { prepareRemoteAuth } from './gitAuth'
import { clearStaleIndexLock, takeTurns } from './gitLock'
import { PlainError } from './plainError'

/**
 * Every draft gets a folder of its own (a Git worktree), so two drafts never touch each other's
 * files and the system's own folder only ever holds the Live Version.
 *
 * In here `system` is the system's own folder, and `drafts` is the folder Atlas keeps drafts in.
 */
export interface DraftFolder {
  branch: string
  folder: string
}

export interface DraftFolderOptions {
  drafts: string
  token?: string
  /** Move a folder to the computer's trash. */
  trash?: (folder: string) => Promise<void>
}

/** Shown to people as is. */
export class UnsavedDraftError extends PlainError {
  constructor() { super('This draft has changes that aren’t saved yet, so Atlas kept it.') }
}

const isLive = (branch: string): boolean => branch === 'main' || branch === 'master'
const real = (path: string): string => { try { return realpathSync.native(path) } catch { return path } }
const isInside = (parent: string, child: string): boolean => {
  const rel = relative(real(parent), real(child))
  return rel !== '' && !rel.startsWith('..')
}

/** Every folder that holds a branch of this system, with folders that have since been deleted by hand. */
async function allFolders(system: string): Promise<DraftFolder[]> {
  const listing = await openRepo(system).raw(['worktree', 'list', '--porcelain', '-z'])
  return listing.split('\0\0').flatMap((entry) => {
    const lines = entry.split('\0')
    const value = (key: string): string | undefined => lines.find((l) => l.startsWith(`${key} `))?.slice(key.length + 1)
    const folder = value('worktree')
    const branch = value('branch')?.replace('refs/heads/', '')
    return folder && branch ? [{ branch, folder }] : []
  })
}

/** Where each draft of a system can be edited right now, including ones made by Claude. */
export async function listDraftFolders(system: string): Promise<DraftFolder[]> {
  return (await allFolders(system)).filter(({ branch, folder }) => !isLive(branch) && existsSync(folder))
}

async function folderOf(system: string, branch: string): Promise<string | undefined> {
  return (await listDraftFolders(system)).find((d) => d.branch === branch)?.folder
}

/** A name nobody uses yet, on this computer or on GitHub. */
function freeName(name: string, taken: string[]): string {
  const slug = slugifyDraft(name) === 'draft/' ? 'draft/untitled' : slugifyDraft(name)
  let branch = slug
  for (let n = 2; taken.includes(branch) || taken.includes(`remotes/origin/${branch}`); n++) branch = `${slug}-${n}`
  return branch
}

/** A free place for a draft, named so a person can recognize it. */
async function newFolder(system: string, branch: string, drafts: string): Promise<string> {
  const parent = join(drafts, basename(system))
  mkdirSync(parent, { recursive: true })
  // Git remembers folders that were deleted by hand, and won't put this branch anywhere else until told.
  const lost = (await allFolders(system)).find((d) => d.branch === branch && !existsSync(d.folder))
  if (lost) await openRepo(system).raw(['worktree', 'remove', '--force', lost.folder])

  const name = branch.replace(/^draft\//, '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[.-]+|[.-]+$/g, '') || 'draft'
  let folder = join(parent, name)
  for (let n = 2; existsSync(folder); n++) folder = join(parent, `${name}-${n}`)
  return folder
}

/**
 * Move the draft that is open in the system's own folder into a folder of its own, with any unsaved
 * changes, and put the Live Version back. If a step fails, everything goes back to how it was.
 */
async function moveOut(system: string, branch: string, { drafts }: DraftFolderOptions): Promise<string> {
  const git = openRepo(system)
  await clearStaleIndexLock(system)
  const status = await git.status()
  if (status.conflicted.length) throw new PlainError('This draft is in the middle of an update. Finish that first.')
  const base = baseName((await git.branch()).all)
  const folder = await newFolder(system, branch, drafts)

  const topOfStash = async (): Promise<string> => (await git.raw(['rev-parse', '--verify', '--quiet', 'refs/stash']).catch(() => '')).trim()
  let unsaved = ''
  if (!status.isClean()) {
    const before = await topOfStash()
    await git.raw(['stash', 'push', '--include-untracked', '-m', `Atlas: moving ${branch} to its own folder`])
    const after = await topOfStash()
    if (after !== before) unsaved = after
  }
  try {
    await git.checkout(base)
    await git.raw(['worktree', 'add', folder, branch])
    if (unsaved) await openRepo(folder).raw(['stash', 'apply', '--index', unsaved])
  } catch (error) {
    // The unsaved changes are still set aside, so the new folder holds nothing that isn't elsewhere.
    if (existsSync(folder)) await git.raw(['worktree', 'remove', '--force', folder])
    await git.checkout(branch)
    if (unsaved) await git.raw(['stash', 'pop', '--index'])
    throw error
  }
  if (unsaved && await topOfStash() === unsaved) await git.raw(['stash', 'drop'])
  return real(folder)
}

/** Show the Live Version in the system's own folder. A draft that is open there moves out first. */
export function openLive(system: string, options: DraftFolderOptions): Promise<string> {
  return takeTurns(system, async () => {
    const git = openRepo(system)
    const { current, detached } = await git.status()
    if (detached || !current) await git.checkout(baseName((await git.branch()).all))
    else if (!isLive(current)) await moveOut(system, current, options)
    return system
  })
}

/** The folder to edit a draft in. One is made if the draft doesn't have one yet. */
export function openDraft(system: string, branch: string, options: DraftFolderOptions): Promise<string> {
  return takeTurns(system, async () => {
    const existing = await folderOf(system, branch)
    if (existing) return existing
    const git = openRepo(system)
    const known = (await git.branch(['-a'])).all
    if (!known.includes(branch) && !known.includes(`remotes/origin/${branch}`)) {
      // Someone else's draft, sent for review since this computer last looked.
      const auth = await prepareRemoteAuth(git, options.token)
      await git.raw([...auth, 'fetch', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`])
    }
    const folder = await newFolder(system, branch, options.drafts)
    await git.raw(['worktree', 'add', folder, branch])
    return real(folder)
  })
}

/** Start a draft from the newest Live Version. `pulled` is false when GitHub couldn't be reached. */
export async function createDraft(system: string, name: string, options: DraftFolderOptions): Promise<DraftFolder & { pulled: boolean }> {
  const { reached } = await refreshMain(system, options.token)
  return takeTurns(system, async () => {
    const git = openRepo(system)
    const { all } = await git.branch(['-a'])
    const base = baseName(all)
    // The copy on this computer can be behind when someone edited the Live Version's files by hand.
    const newest = all.includes(`remotes/origin/${base}`)
      && (!all.includes(base) || (await git.raw(['rev-list', '--count', `origin/${base}..${base}`])).trim() === '0')
      ? `origin/${base}` : base

    const branch = freeName(name, all)
    const folder = await newFolder(system, branch, options.drafts)
    await git.raw(['worktree', 'add', '--no-track', '-b', branch, folder, newest])
    return { branch, folder: real(folder), pulled: reached }
  })
}

/** Turn changes made to the Live Version's own files into a draft, and put the Live Version back. */
export function moveChangesToDraft(system: string, name: string, options: DraftFolderOptions): Promise<DraftFolder> {
  return takeTurns(system, async () => {
    const git = openRepo(system)
    const { all, current } = await git.branch(['-a'])
    const branch = freeName(name, all)
    await clearStaleIndexLock(system)
    await git.checkoutLocalBranch(branch)
    try {
      return { branch, folder: await moveOut(system, branch, options) }
    } catch (error) {
      await git.checkout(current)
      await git.branch(['-D', branch])
      throw error
    }
  })
}

/** Remove a draft's folder. Files that Git doesn't keep a copy of go to the trash instead of disappearing. */
async function removeFolder(system: string, folder: string, trash: DraftFolderOptions['trash']): Promise<void> {
  const left = (await openRepo(folder).raw(['status', '--porcelain', '--ignored', '-z']))
    .split('\0').filter((line) => line && !/(^|[ /])(\.DS_Store|Thumbs\.db)$/.test(line))
  if (left.length) {
    if (!trash) throw new UnsavedDraftError()
    await trash(folder)
  }
  await openRepo(system).raw(['worktree', 'remove', '--force', folder])
}

/** Put a draft away. Its changes are saved first and the draft itself stays, so it can be opened again. */
export function putDraftAway(system: string, branch: string, { drafts, trash }: DraftFolderOptions): Promise<void> {
  return takeTurns(system, async () => {
    const folder = await folderOf(system, branch)
    // Folders that Claude or the person made are theirs to remove.
    if (!folder || !isInside(drafts, folder)) return
    const git = openRepo(folder)
    await clearStaleIndexLock(folder)
    if (!(await git.status()).isClean()) {
      await git.add('-A')
      await git.commit('Saved before putting this draft away')
    }
    await removeFolder(system, folder, trash)
  })
}

/**
 * Clean up after a draft was published. Returns false if the draft has no folder of its own.
 * Never loses work: unsaved changes keep the whole draft, and saved changes that were never sent
 * to GitHub keep the draft without its folder.
 */
export function deletePublishedDraft(system: string, branch: string, { drafts, trash }: DraftFolderOptions): Promise<boolean> {
  return takeTurns(system, async () => {
    const folder = await folderOf(system, branch)
    if (!folder || real(folder) === real(system)) return false
    if (!(await openRepo(folder).status()).isClean()) throw new UnsavedDraftError()
    if (!isInside(drafts, folder)) return true
    await removeFolder(system, folder, trash)
    const git = openRepo(system)
    const unsent = (await git.raw(['rev-list', '--count', branch, '--not', '--remotes'])).trim()
    if (unsent === '0') await git.branch(['-D', branch])
    return true
  })
}
