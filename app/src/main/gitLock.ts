import { promises as fs } from 'fs'
import { join, resolve } from 'path'

/** A leftover index.lock older than this is treated as stale (a crashed/interrupted git op).
 *  Atlas serializes its own git operations and they finish in well under a second, so a lock
 *  this old is not a real in-progress operation. */
export const STALE_LOCK_MS = 5000

/** Where Git keeps its records for a folder. A draft's own folder only has a file that points there. */
async function gitFolder(repoPath: string): Promise<string> {
  const git = join(repoPath, '.git')
  if ((await fs.stat(git)).isDirectory()) return git
  return resolve(repoPath, (await fs.readFile(git, 'utf-8')).replace(/^gitdir:\s*/, '').trim())
}

const turns = new Map<string, Promise<unknown>>()

/** Run work on a system one piece at a time, so an update never lands in the middle of moving a draft. */
export function takeTurns<T>(repoPath: string, work: () => Promise<T>): Promise<T> {
  const mine = (turns.get(repoPath) ?? Promise.resolve()).then(work, work)
  turns.set(repoPath, mine)
  return mine
}

/**
 * Remove a leftover `.git/index.lock` if it's stale, so a crashed or interrupted git process
 * doesn't wedge the repo ("Unable to create index.lock: File exists"). A *fresh* lock (younger
 * than STALE_LOCK_MS) is left alone in case an operation is genuinely mid-flight.
 *
 * `now` is injectable for testing. Returns true if a stale lock was cleared.
 */
export async function clearStaleIndexLock(repoPath: string, now: number = Date.now()): Promise<boolean> {
  try {
    const lockPath = join(await gitFolder(repoPath), 'index.lock')
    const st = await fs.stat(lockPath)
    if (now - st.mtimeMs >= STALE_LOCK_MS) {
      await fs.rm(lockPath, { force: true })
      return true
    }
  } catch {
    // No lock file (the common case), or the path isn't accessible — nothing to clear.
  }
  return false
}
