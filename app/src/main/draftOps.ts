import { openRepo } from './git'
import { prepareRemoteAuth } from './gitAuth'
import { clearStaleIndexLock, takeTurns } from './gitLock'
import { PlainError } from './plainError'

/** The branch that holds the Live Version. */
export function baseName(all: string[]): string {
  return !all.includes('main') && all.includes('master') ? 'master' : 'main'
}

export function slugifyDraft(name: string): string {
  return 'draft/' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
}

export interface AdoptableBranch {
  name: string
  isRemoteOnly: boolean
}

/** Branches the app could adopt: local + remote (origin/*), excluding main/master. */
export async function listAdoptableBranches(repoPath: string): Promise<AdoptableBranch[]> {
  const git = openRepo(repoPath)
  const info = await git.branch(['-a'])
  const skip = new Set(['main', 'master'])
  const local = new Set<string>()
  const result: AdoptableBranch[] = []

  for (const raw of info.all) {
    if (raw.startsWith('remotes/')) continue
    if (skip.has(raw)) continue
    local.add(raw)
    result.push({ name: raw, isRemoteOnly: false })
  }
  for (const raw of info.all) {
    if (!raw.startsWith('remotes/origin/')) continue
    const name = raw.replace('remotes/origin/', '')
    if (skip.has(name) || name === 'HEAD' || local.has(name)) continue
    result.push({ name, isRemoteOnly: true })
  }
  return result
}

/**
 * Fetch origin's base branch and fast-forward the local Live Version when possible.
 * Never disturbs the current branch or working tree; diverged/non-ff cases are left as-is.
 * Returns whether the local base advanced, and whether GitHub could be reached at all.
 */
export function refreshMain(repoPath: string, token?: string): Promise<{ updated: boolean; reached: boolean }> {
  return takeTurns(repoPath, () => refresh(repoPath, token))
}

async function refresh(repoPath: string, token?: string): Promise<{ updated: boolean; reached: boolean }> {
  const git = openRepo(repoPath)
  const info = await git.branch()
  const base = baseName(info.all)
  const before = await git.revparse([base]).catch(() => '')
  await prepareRemoteAuth(git, token)
  try {
    await git.raw(['fetch', 'origin', base])
  } catch {
    return { updated: false, reached: false } // offline / no remote
  }
  await clearStaleIndexLock(repoPath)
  const current = (await git.status()).current
  if (current === base) {
    try { await git.merge(['--ff-only', `origin/${base}`]) } catch { /* diverged — leave local as-is */ }
  } else {
    // Advance the local base ref to origin without checking it out (fast-forward only).
    try { await git.raw(['fetch', 'origin', `${base}:${base}`]) } catch { /* non-ff — ignore */ }
  }
  const after = await git.revparse([base]).catch(() => '')
  return { updated: before !== after, reached: true }
}

export type UpdateFromLiveResult =
  | { ok: true; updated: boolean }
  | { ok: false; conflicted: true; files: string[] }

/**
 * Bring the current draft up to date with the Live Version (origin base branch) before publishing.
 * Merges cleanly when possible; on a real overlap it aborts the merge so the draft is left untouched.
 */
export async function updateFromLive(repoPath: string, token?: string): Promise<UpdateFromLiveResult> {
  const git = openRepo(repoPath)
  const info = await git.branch()
  const base = baseName(info.all)

  // Fetch the latest Live Version. Offline / no remote => nothing to merge, proceed.
  try {
    await prepareRemoteAuth(git, token)
    await git.raw(['fetch', 'origin', base])
  } catch {
    return { ok: true, updated: false }
  }

  // Anything new on origin/base the draft doesn't already have?
  const behind = (await git.raw(['rev-list', '--count', `HEAD..origin/${base}`])).trim()
  if (behind === '0') return { ok: true, updated: false }

  await clearStaleIndexLock(repoPath)
  try {
    await git.merge([`origin/${base}`])
    return { ok: true, updated: true }
  } catch {
    // Conflict: capture overlapping files, then abort so the working tree is exactly as the user left it.
    const files = (await git.raw(['diff', '--name-only', '--diff-filter=U']))
      .split('\n').map(s => s.trim()).filter(Boolean)
    await git.merge(['--abort'])
    return { ok: false, conflicted: true, files }
  }
}

/** Shown to people as is. */
export class ChangedElsewhereError extends PlainError {
  constructor() { super('Someone else changed the same part of this draft, so it wasn’t sent. Your version is safe on this computer. Ask your admin to help bring the two together.') }
}

/**
 * Bring in what someone else, or Claude, added to this draft on GitHub, because GitHub turns away a
 * draft that's missing it. When both changed the same part, the draft is left as it was.
 */
export function bringInAdded(repoPath: string, branch: string, token?: string): Promise<{ updated: boolean }> {
  return takeTurns(repoPath, async () => {
    const git = openRepo(repoPath)
    await prepareRemoteAuth(git, token)
    if (!(await git.raw(['ls-remote', '--heads', 'origin', `refs/heads/${branch}`])).trim()) return { updated: false }   // never sent
    await git.raw(['fetch', 'origin', `+refs/heads/${branch}:refs/remotes/origin/${branch}`])
    const added = `refs/remotes/origin/${branch}`
    if ((await git.raw(['rev-list', '--count', `HEAD..${added}`])).trim() === '0') return { updated: false }

    await clearStaleIndexLock(repoPath)
    try {
      await git.merge(['-m', 'Brought in changes to this draft', added])
      return { updated: true }
    } catch (error) {
      const clashes = (await git.raw(['diff', '--name-only', '--diff-filter=U'])).trim()
      if (!clashes) throw error
      await git.merge(['--abort'])
      throw new ChangedElsewhereError()
    }
  })
}
