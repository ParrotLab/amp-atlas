import type { CloudWork, FoundWork } from '../shared/drafts/cloud'
import { cloudMark } from './claudeLinks'
import { listDraftFolders, openDraft, type DraftFolderOptions } from './draftFolders'
import { baseName } from './draftOps'
import { openRepo } from './git'
import { prepareRemoteAuth } from './gitAuth'
import { clearStaleIndexLock, takeTurns } from './gitLock'

const ID = /^[a-z0-9]{8,40}$/

/** The branch on GitHub that holds this work, found by the line Claude ends its commits with. */
async function branchFor(system: string, id: string): Promise<string | null> {
  const git = openRepo(system)
  const base = baseName((await git.branch(['-a'])).all)
  const newest = (await git.raw(['log', '--remotes=origin', '--not', `origin/${base}`, '--fixed-strings', `--grep=${cloudMark(id)}`, '--max-count=1', '--format=%H'])).trim()
  if (!newest) return null
  const holding = await git.raw(['for-each-ref', '--contains', newest, '--sort=-committerdate', '--format=%(refname:lstrip=3)', 'refs/remotes/origin'])
  return holding.split('\n').find((b) => b && b !== 'HEAD' && b !== base) ?? null
}

/** Add what Claude pushed since to a draft that's already here. Waits while the draft has unsaved changes. */
function catchUp(folder: string, branch: string): Promise<void> {
  return takeTurns(folder, async () => {
    const git = openRepo(folder)
    const theirs = `refs/remotes/origin/${branch}`
    if ((await git.raw(['for-each-ref', theirs])).trim() === '') return
    if ((await git.raw(['rev-list', '--count', `HEAD..${theirs}`])).trim() === '0' || !(await git.status()).isClean()) return
    await clearStaleIndexLock(folder)
    await git.raw(['merge', '-m', 'Brought in more of Claude’s work', theirs]).catch(() => '')
    // The person and Claude changed the same part. The draft stays as the person left it.
    if ((await git.raw(['ls-files', '--unmerged'])).trim()) await git.raw(['merge', '--abort'])
  })
}

/**
 * Look on GitHub for work that was started in the cloud. Each one that's new gets a folder, so it's a
 * draft like any other. One that was found before only catches up, and stays gone if it was deleted.
 */
export async function findCloudWork(system: string, work: CloudWork[], options: DraftFolderOptions): Promise<FoundWork[]> {
  await takeTurns(system, async () => {
    const git = openRepo(system)
    await prepareRemoteAuth(git, options.token)
    await git.raw(['fetch', 'origin', '+refs/heads/*:refs/remotes/origin/*'])
  })
  const found: FoundWork[] = []
  for (const { id, branch: before } of work) {
    const branch = before ?? (ID.test(id) ? await branchFor(system, id) : null)
    if (!branch) continue
    const folder = (await listDraftFolders(system)).find((d) => d.branch === branch)?.folder
      ?? (before ? null : await openDraft(system, branch, options))
    if (!folder) continue
    await catchUp(folder, branch)
    found.push({ id, branch, folder })
  }
  return found
}
