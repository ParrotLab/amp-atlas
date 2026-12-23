import { readFile, stat } from 'fs/promises'
import { join } from 'path'
import { friendlyFileName } from '../shared/system/fileName'
import { findProjects, projectOf, publishedTitle, readProject, type LocalDraft, type Project, type Published } from '../shared/work/work'
import { listDraftFolders } from './draftFolders'
import { baseName } from './draftOps'
import { listFiles } from './fsops'
import { openRepo } from './git'
import { changedFiles } from './submitCheck'

const FIELD = '\x1f'
const ENTRY = '\x1e'

/** The Live Version's own name in this copy, whatever draft is open. */
async function liveVersion(folder: string): Promise<string> {
  const { all } = await openRepo(folder).branch(['-a'])
  const name = baseName(all)
  return all.includes(`remotes/origin/${name}`) ? `origin/${name}` : name
}

/** When each project last changed in the Live Version. */
async function lastChanges(folder: string, live: string): Promise<Map<string, string>> {
  const log = await openRepo(folder).raw(['-c', 'core.quotePath=false', 'log', live, `--format=${ENTRY}%cI`, '--name-only', '--', 'work'])
  const changed = new Map<string, string>()
  for (const entry of log.split(ENTRY).slice(1)) {
    const [at, ...files] = entry.split('\n')
    for (const file of files) {
      const project = projectOf(file)
      if (project && !changed.has(project)) changed.set(project, at)
    }
  }
  return changed
}

export async function listProjects(folder: string): Promise<Project[]> {
  const found = findProjects(await listFiles(folder))
  if (!found.length) return []
  const changed = await liveVersion(folder).then((live) => lastChanges(folder, live)).catch(() => new Map<string, string>())
  return Promise.all(found.map(async ({ path, open }) => ({
    path,
    open,
    name: friendlyFileName(path.split('/').pop()!),
    ...readProject(await readFile(join(folder, open), 'utf-8').catch(() => '')),
    changedAt: changed.get(path) ?? null,
  })))
}

/** The projects as they are in the Live Version, whatever this folder has open. */
export async function liveProjects(folder: string): Promise<Pick<Project, 'path' | 'name' | 'state' | 'approved'>[]> {
  const repo = openRepo(folder)
  const live = await liveVersion(folder)
  const files = (await repo.raw(['ls-tree', '-r', '--name-only', '-z', live, '--', 'work'])).split('\0').filter(Boolean)
  return Promise.all(findProjects(files).map(async ({ path, open }) => {
    const { state, approved } = readProject(await repo.raw(['show', `${live}:${open}`]))
    return { path, name: friendlyFileName(path.split('/').pop()!), state, approved }
  }))
}

/** What was published in the last few weeks, newest first. */
export async function listPublished(folder: string, days = 30): Promise<Published[]> {
  const live = await liveVersion(folder)
  const log = await openRepo(folder).raw([
    '-c', 'core.quotePath=false', 'log', live, '--first-parent', '-m', `--since=${days}.days`, '--name-only',
    `--format=${ENTRY}${['%H', '%cI', '%an', '%s', '%b'].join(FIELD)}${FIELD}`,
  ])
  return log.split(ENTRY).slice(1).map((entry) => {
    const [id, at, by, subject, body, files = ''] = entry.split(FIELD)
    return { id, at, by, title: publishedTitle(subject, body), files: files.split('\n').filter(Boolean) }
  })
}

/** What each draft on this computer changes, and when it last did. */
export async function listDrafts(system: string): Promise<LocalDraft[]> {
  const live = await liveVersion(system)
  const drafts = await Promise.all((await listDraftFolders(system)).map(async ({ branch, folder }): Promise<LocalDraft | null> => {
    try {
      const files = await changedFiles(folder)
      const repo = openRepo(folder)
      const saved = (await repo.raw(['log', '-1', '--format=%cI', `${live}..HEAD`])).trim()
      const { files: unsaved } = await repo.status()
      const times = await Promise.all(unsaved.map((f) => stat(join(folder, f.path)).then((s) => s.mtimeMs, () => 0)))
      const last = Math.max(saved ? Date.parse(saved) : 0, ...times)
      return { branch, files: files.map((f) => f.path), changedAt: last ? new Date(last).toISOString() : null }
    } catch { return null } // removed a moment ago
  }))
  return drafts.flatMap((d) => d ?? [])
}
