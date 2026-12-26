import { readFile, stat } from 'fs/promises'
import { join } from 'path'
import { breakthroughId, planFiles, planProject, readBreakthrough, type Breakthrough, type PlannedProject, type Plans, type ReadFrom, type SystemPlanning } from '../shared/planning/planning'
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

/** Some files, and a way to read them. */
interface Source {
  files: string[]
  read: (path: string) => Promise<string>
}

const onDisk = async (folder: string): Promise<Source> => ({
  files: await listFiles(folder), read: (path) => readFile(join(folder, path), 'utf-8').catch(() => ''),
})

/** The work folder as it was last published, even when the files on this computer are behind. */
async function asPublished(folder: string): Promise<Source> {
  const repo = openRepo(folder)
  try {
    const live = await liveVersion(folder)
    const files = (await repo.raw(['ls-tree', '-r', '--name-only', '-z', live, '--', 'work'])).split('\0').filter(Boolean)
    return { files, read: (path) => repo.raw(['show', `${live}:${path}`]).catch(() => '') }
  } catch { return onDisk(folder) } // nothing was ever published
}

export async function listProjects(folder: string): Promise<Project[]> {
  const { files, read } = await asPublished(folder)
  const found = findProjects(files)
  if (!found.length) return []
  const changed = await liveVersion(folder).then((live) => lastChanges(folder, live)).catch(() => new Map<string, string>())
  return Promise.all(found.map(async ({ path, open }) => ({
    path,
    open,
    name: friendlyFileName(path.split('/').pop()!),
    ...readProject(await read(open)),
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

/** What one folder says about these projects and breakthroughs. Everything, when no paths are given. */
async function readPlans(from: ReadFrom, changed: Map<string, string>, only?: Set<string>, source?: Source): Promise<Plans> {
  const { files, read } = source ?? await onDisk(from.folder)
  const projects = findProjects(files).filter(({ path }) => !only || only.has(path)).map(async ({ path, open }): Promise<PlannedProject> => {
    const own = files.filter((f) => /\.md$/i.test(f) && (f === path || f.startsWith(`${path}/`)))
    const docs = Object.fromEntries(await Promise.all(own.map(async (f) => [f.slice(path.length + 1), planFiles({ path, open }, f) ? await read(f) : ''] as const)))
    const main = docs[open.slice(path.length + 1)]
    return planProject({ path, open, name: friendlyFileName(path.split('/').pop()!), ...readProject(main), changedAt: changed.get(path) ?? null }, docs, from)
  })
  const breakthroughs = files.filter((f) => breakthroughId(f) && (!only || only.has(f))).map(async (f): Promise<Breakthrough> => readBreakthrough(f, await read(f), from))
  return { projects: await Promise.all(projects), breakthroughs: await Promise.all(breakthroughs) }
}

/** The project or breakthrough a changed file is part of. */
const planOf = (file: string): string | null => breakthroughId(file) ? file : projectOf(file)

/** Every version a file in the work folder has had in the Live Version, as “its id, its path”. */
async function everPublished(folder: string, live: string): Promise<Set<string>> {
  const log = await openRepo(folder).raw(['-c', 'core.quotePath=false', 'log', live, '-m', '--raw', '--no-abbrev', '--no-renames', '--format=', '--', 'work'])
  return new Set([...log.matchAll(/^:\S+ \S+ \S+ (\S+) \S+\t(.+)$/gm)].map(([, id, path]) => `${id} ${path}`))
}

/** The files a draft still has to publish. One that someone else published can be on this computer for a while. */
async function notPublished(folder: string, files: string[], published: Set<string>): Promise<string[]> {
  if (!files.length) return []
  const there = (await Promise.all(files.map((f) => stat(join(folder, f)).then(() => f, () => null)))).flatMap((f) => f ?? [])
  const ids = there.length ? (await openRepo(folder).raw(['hash-object', '--', ...there])).trim().split('\n') : []
  return there.filter((f, i) => !published.has(`${ids[i]} ${f}`))
}

/**
 * Every breakthrough and project in a system, as they are in the Live Version. `mine` has the ones this
 * person is changing, once for each draft and as that draft has them.
 */
export async function listPlanning(folder: string): Promise<SystemPlanning> {
  const live = await liveVersion(folder)
  const changed = await lastChanges(folder, live).catch(() => new Map<string, string>())
  const [found, drafts, places, published] = await Promise.all([
    asPublished(folder).then((source) => readPlans({ branch: null, folder }, changed, undefined, source)), listDrafts(folder), listDraftFolders(folder), everPublished(folder, live).catch(() => new Set<string>()),
  ])
  const mine: Plans = { projects: [], breakthroughs: [] }
  for (const draft of drafts.sort((a, b) => (b.changedAt ?? '').localeCompare(a.changedAt ?? ''))) {
    const at = places.find((d) => d.branch === draft.branch)?.folder
    if (!at) continue
    const paths = new Set((await notPublished(at, draft.files.filter(planOf), published)).flatMap((f) => planOf(f) ?? []))
    if (!paths.size) continue
    const now = await readPlans({ branch: draft.branch, folder: at }, changed, paths)
    mine.projects.push(...now.projects.map((p) => ({ ...p, changedAt: draft.changedAt ?? p.changedAt })))
    mine.breakthroughs.push(...now.breakthroughs)
  }
  // What isn't published yet is only in a draft, so that's the one to show.
  for (const p of mine.projects) if (!found.projects.some((known) => known.path === p.path)) found.projects.push({ ...p, linkedDrafts: [...p.linkedDrafts] })
  for (const b of mine.breakthroughs) if (!found.breakthroughs.some((known) => known.path === b.path)) found.breakthroughs.push(b)
  // Each draft links itself to its project in its own copy, so those are gathered from all of them.
  for (const { folder: at } of places) {
    const links = (await listFiles(at).catch(() => [])).filter((f) => /\/drafts\/[^/]+\.md$/.test(f) && projectOf(f))
    if (!links.length) continue
    const extra = await readPlans({ branch: null, folder: at }, changed, new Set(links.map((f) => projectOf(f)!)))
    for (const project of [...found.projects, ...mine.projects]) {
      const more = extra.projects.find((p) => p.path === project.path)?.linkedDrafts ?? []
      project.linkedDrafts.push(...more.filter((l) => !project.linkedDrafts.some((known) => known.branch === l.branch)))
    }
  }
  return { ...found, mine }
}
