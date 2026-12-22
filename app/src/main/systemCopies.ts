import { existsSync, mkdirSync, renameSync, rmSync } from 'fs'
import { basename, dirname, join } from 'path'
import { openRepo } from './git'
import { authConfigArgs } from './gitAuth'
import { clearStaleIndexLock } from './gitLock'
import { parseOwnerRepo } from './githubUrl'
import { refreshMain } from './draftOps'

export interface CopyOptions {
  /** Atlas's own folder on this computer. */
  home: string
  token: string
  /** Where a repo is downloaded from. Tests point it at a folder. */
  urlOf?: (repo: string) => string
  onPercent?: (percent: number) => void
}

const githubUrl = (repo: string): string => `https://github.com/${repo}.git`

/** `repo` is owner/name, already checked by the settings reader, so it can't lead out of `home`. */
export const folderFor = (home: string, repo: string): string => join(home, ...repo.split('/'))

/** True when a folder is a working copy of this repo. */
export async function isCopyOf(folder: string, repo: string, urlOf = githubUrl): Promise<boolean> {
  try {
    if (!existsSync(join(folder, '.git'))) return false
    const git = openRepo(folder)
    const origin = (await git.remote(['get-url', 'origin']))?.trim() ?? ''
    const parsed = parseOwnerRepo(origin)
    const matches = parsed ? `${parsed.owner}/${parsed.repo}`.toLowerCase() === repo.toLowerCase() : origin === urlOf(repo)
    if (!matches) return false
    await git.revparse(['--verify', 'HEAD^{tree}'])
    await git.status()
    return true
  } catch { return false }
}

/**
 * Make sure this computer has a working, up-to-date copy of a repo, and return its folder. A copy
 * that no longer works is replaced. The old one is moved aside and never deleted, because it can
 * hold changes that were never published.
 */
export async function keepCopy(repo: string, { home, token, urlOf = githubUrl, onPercent }: CopyOptions): Promise<string> {
  const folder = folderFor(home, repo)
  await clearStaleIndexLock(folder)
  if (await isCopyOf(folder, repo, urlOf)) {
    await refreshMain(folder, token)
    return folder
  }

  // Download beside the final place, so a half-finished download never looks like a system.
  const partial = `${folder}.downloading`
  rmSync(partial, { recursive: true, force: true })
  mkdirSync(dirname(folder), { recursive: true })
  try {
    await openRepo(dirname(folder), {
      config: authConfigArgs(token).filter((arg) => arg !== '-c'),
      // Give up on a connection that has gone quiet.
      timeout: { block: 60_000 },
      progress: ({ stage, progress }) => { if (stage === 'receiving') onPercent?.(progress) },
    }).clone(urlOf(repo), partial)
    if (existsSync(folder)) {
      const aside = join(home, 'Replaced copies')
      mkdirSync(aside, { recursive: true })
      renameSync(folder, join(aside, `${basename(folder)} ${new Date().toISOString().replace(/[:.]/g, '-')}`))
    }
    renameSync(partial, folder)
  } catch (error) {
    rmSync(partial, { recursive: true, force: true })
    throw error
  }
  return folder
}

/** What a failed download means for the person, in words they can act on. */
export function explainFailure(error: unknown): string {
  const text = String(error)
  if (/not found|403|denied|authentication failed/i.test(text)) return 'GitHub says you can’t open this one yet. Ask your admin to give you access.'
  if (/no space left/i.test(text)) return 'This computer is out of space. Free some up and try again.'
  if (/could not resolve|unable to access|timed? ?out|connection|network|block timeout/i.test(text)) return 'Atlas couldn’t reach GitHub. Check your connection and try again.'
  return 'The download didn’t finish. Try again, and tell your admin if it keeps happening.'
}
