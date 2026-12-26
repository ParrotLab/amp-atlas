import { vi } from 'vitest'
import { readSystem } from '../../../shared/system/readSystem'
import type { CompanyTeam, SystemAbout } from '../../../shared/company/about'
import type { CloudWork, FoundWork } from '../../../shared/drafts/cloud'
import { friendlyFileName } from '../../../shared/system/fileName'
import { breakthroughId, planProject, readBreakthrough, type ReadFrom, type SystemPlanning } from '../../../shared/planning/planning'
import { findProjects, projectOf, readProject, type LocalDraft, type Project, type Published } from '../../../shared/work/work'
import type { DraftReadRequest } from '../../../shared/api/ask'
import type { SubmitCheck } from '../../../shared/drafts/submitCheck'
import type { Clash, ClashChoice, LiveUpdate } from '../../../shared/drafts/liveUpdate'

/**
 * A small in-memory stand-in for `window.api`: a folder of files plus drafts, so a screen can be
 * tested the way a person uses it. Everything here is made up ("Demo System").
 *
 * Each call is a vi.fn, so a test can check what was asked for or override one answer.
 */
export const ROOT = '/demo/system'
/** Where a draft with a folder of its own lives. */
export const folderOf = (branch: string) => `/demo/drafts/${branch.replace('draft/', '')}`
const abs = (rel: string) => `${ROOT}/${rel}`

export interface FakeWorld {
  /** Files on each branch, by path inside the system. */
  branches: Record<string, Record<string, string>>
  /** The branch in the system's own folder. */
  current: string
  /** Files as last saved, for each branch with changes. */
  saved: Record<string, Record<string, string>>
  /** Drafts that have a folder of their own. */
  folders: Set<string>
  unpublished: Set<string>
  pr: null | {
    number: number; title: string; body: string; state: string; draft: boolean; canSkipApproval?: boolean
    reviewState: 'in_review' | 'changes_requested' | 'approved'; reviewers: string[]
  }
  merged: string | null
  /** What bringing in the Live Version answers. A clash also has the versions to choose from. */
  update: LiveUpdate
  clash: Clash
  /** Tell the screen that these files changed on disk, as the folder watcher does. Paths starting with / are used as is. */
  touch: (...rels: string[]) => void
  files: () => Record<string, string>
}

const LIVE = {
  'README.md': '# Demo System\n',
  'readmes/guide.md': '# Guide\n',
  'readmes/tips.md': '# Tips\n',
  'work/ideas/one.md': '# One\n',
  'work/ideas/two.md': '# Two\n',
}

export function createFakeApi(start: { current?: string; branches?: string[] } = {}) {
  const listeners = new Set<(paths: string[]) => void>()
  const folders = new Set(['readmes', 'reference', 'work', 'work/ideas'])

  const world: FakeWorld = {
    branches: { main: { ...LIVE } },
    current: 'main',
    saved: { main: { ...LIVE } },
    folders: new Set(),
    unpublished: new Set(),
    pr: null,
    merged: null,
    update: { state: 'current' },
    clash: { live: 'l1', draft: 'd1', files: [] },
    touch: (...rels) => listeners.forEach(l => l(rels.map(r => r.startsWith('/') ? r : abs(r)))),
    files: () => world.branches[world.current],
  }
  for (const b of start.branches ?? []) { world.branches[b] = { ...LIVE }; world.saved[b] = { ...LIVE } }
  if (start.current) {
    world.branches[start.current] ??= { ...LIVE }
    world.saved[start.current] ??= { ...LIVE }
    world.current = start.current
  }

  /** The draft whose own folder a path is in, or whatever the system's folder holds. */
  const branchAt = (p: string) => [...world.folders].find(b => p === folderOf(b) || p.startsWith(folderOf(b) + '/')) ?? world.current
  const rootAt = (p: string) => p.startsWith(ROOT) ? ROOT : folderOf(branchAt(p))
  const filesAt = (p: string) => world.branches[branchAt(p)]
  const rel = (p: string) => p.slice(rootAt(p).length + 1)
  const savedAt = (p: string) => world.saved[branchAt(p)] ??= { ...filesAt(p) }
  const changes = (root: string) => {
    const now = filesAt(root)
    const saved = savedAt(root)
    return {
      modified: Object.keys(now).filter(f => f in saved && now[f] !== saved[f]),
      not_added: Object.keys(now).filter(f => !(f in saved)),
      deleted: Object.keys(saved).filter(f => !(f in now)),
    }
  }
  const dirty = (root: string) => Object.values(changes(root)).some(list => list.length > 0)
  const draftBranch = (name: string) => `draft/${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`

  const fs = {
    readDirectory: vi.fn(async (path: string) => {
      const base = path === rootAt(path) ? '' : rel(path) + '/'
      const names = new Map<string, boolean>()
      for (const f of [...Object.keys(filesAt(path)), ...[...folders].map(d => d + '/')]) {
        if (!f.startsWith(base) || f === base) continue
        const [first, ...rest] = f.slice(base.length).split('/')
        names.set(first, names.get(first) || rest.length > 0)
      }
      return {
        ok: true,
        entries: [...names].map(([name, isDirectory]) => ({ name, isDirectory, path: `${path}/${name}` })),
      }
    }),
    readFile: vi.fn(async (path: string) => {
      const content = filesAt(path)[rel(path)]
      return content === undefined ? { ok: false, error: 'Not found' } : { ok: true, content }
    }),
    writeFile: vi.fn(async (path: string, content: string, _expected?: string) => { filesAt(path)[rel(path)] = content; return { ok: true } }),
    stat: vi.fn(async (path: string) => ({ ok: rel(path) in filesAt(path) })),
    watch: vi.fn(async () => ({ ok: true })),
    unwatch: vi.fn(async () => ({ ok: true })),
    onChanged: vi.fn((cb: (paths: string[]) => void) => { listeners.add(cb); return () => { listeners.delete(cb) } }),
    mkdir: vi.fn(async (path: string) => { folders.add(rel(path)); return { ok: true } }),
    createFile: vi.fn(async (path: string, content: string) => {
      if (rel(path) in filesAt(path)) return { ok: false, error: 'That name is already taken.' }
      filesAt(path)[rel(path)] = content
      return { ok: true }
    }),
    move: vi.fn(async (from: string, to: string) => {
      const files = filesAt(from)
      for (const f of Object.keys(files)) {
        if (f !== rel(from) && !f.startsWith(rel(from) + '/')) continue
        files[rel(to) + f.slice(rel(from).length)] = files[f]
        delete files[f]
      }
      if (folders.delete(rel(from))) folders.add(rel(to))
      return { ok: true }
    }),
    delete: vi.fn(async (path: string) => {
      const files = filesAt(path)
      for (const f of Object.keys(files)) if (f === rel(path) || f.startsWith(rel(path) + '/')) delete files[f]
      folders.delete(rel(path))
      return { ok: true }
    }),
    listFolders: vi.fn(async () => ({ ok: true, folders: [...folders] })),
    listFiles: vi.fn(async (path: string) => ({ ok: true, files: Object.keys(filesAt(path)) })),
  }

  const plansAt = (from: ReadFrom, only: (path: string) => boolean): SystemPlanning => {
    const files = filesAt(from.folder)
    return {
      projects: findProjects(Object.keys(files)).filter(p => only(p.path)).map(({ path, open }) => planProject(
        { path, open, name: friendlyFileName(path.split('/').pop()!), ...readProject(files[open]), changedAt: null },
        Object.fromEntries(Object.entries(files).filter(([f]) => f === path || f.startsWith(`${path}/`)).map(([f, text]) => [f.slice(path.length + 1), text])), from)),
      breakthroughs: Object.keys(files).filter(f => breakthroughId(f) && only(f)).map(f => readBreakthrough(f, files[f], from)),
    }
  }
  /** What the main process does: a draft's own version of what it changes wins over the Live Version. */
  const planning = (): SystemPlanning => {
    const found = plansAt({ branch: null, folder: ROOT }, () => true)
    for (const branch of world.folders) {
      const now = world.branches[branch]
      const mine = Object.keys(now).filter(f => now[f] !== world.branches.main[f]).map(f => breakthroughId(f) ? f : projectOf(f))
      const own = plansAt({ branch, folder: folderOf(branch) }, path => mine.includes(path))
      found.projects = [...found.projects.filter(p => !own.projects.some(o => o.path === p.path)), ...own.projects]
      found.breakthroughs = [...found.breakthroughs.filter(b => !own.breakthroughs.some(o => o.path === b.path)), ...own.breakthroughs]
    }
    return found
  }

  const git = {
    fileWatchers: vi.fn(async (_root: string, _file: string) => ({ ok: true, watchers: [] })),
    publishedDraft: vi.fn(async (_root: string, _branch: string): Promise<{ ok: boolean; published: { number: number; title: string; by: string; at: string } | null }> => ({ ok: true, published: null })),
    status: vi.fn(async (root: string) => ({ ok: true, status: { current: branchAt(root), ...changes(root), isClean: !dirty(root) } })),
    log: vi.fn(async () => ({ ok: true, log: [{ hash: 'a1', date: new Date().toISOString(), message: 'Saved', author_name: 'Sam' }] })),
    hasUnpublishedWork: vi.fn(async (root: string) => ({ ok: true, hasWork: dirty(root) || world.unpublished.has(branchAt(root)) })),
    refreshMain: vi.fn(async () => ({ ok: true, updated: false })),
    save: vi.fn(async (root: string) => {
      world.saved[branchAt(root)] = { ...filesAt(root) }
      world.unpublished.add(branchAt(root))
      return { ok: true }
    }),
    discard: vi.fn(async (root: string) => { world.branches[branchAt(root)] = { ...savedAt(root) }; return { ok: true } }),
    deleteBranch: vi.fn(async (_root: string, branch: string): Promise<{ ok: boolean; error?: string; unsaved?: boolean }> => {
      world.folders.delete(branch)
      delete world.branches[branch]
      return { ok: true }
    }),
    updateFromLive: vi.fn(async (): Promise<{ ok: boolean; updated?: boolean; files?: string[] }> => ({ ok: true, updated: false })),
    publish: vi.fn(async () => ({ ok: true })),
    createPR: vi.fn(async (_root: string, title: string, body: string, reviewers: string[]) => {
      world.pr = { number: 7, title, body, state: 'OPEN', draft: false, reviewState: 'in_review', reviewers }
      return { ok: true, url: 'https://github.com/demo/system/pull/7' }
    }),
    updatePR: vi.fn(async () => ({ ok: true })),
    convertPrToDraft: vi.fn(async () => { if (world.pr) world.pr = { ...world.pr, draft: true }; return { ok: true } }),
    markPrReady: vi.fn(async () => { if (world.pr) world.pr = { ...world.pr, draft: false }; return { ok: true } }),
    mergePR: vi.fn(async (root: string) => { world.branches.main = { ...filesAt(root) }; delete world.saved.main; world.pr = null; return { ok: true } }),
    prStatus: vi.fn(async (): Promise<Record<string, unknown>> => world.pr
      ? { ok: true, hasPR: true, pr: { ...world.pr, url: 'https://github.com/demo/system/pull/7', changesRequestedBy: [], reviewDetails: [] } }
      : { ok: true, hasPR: false }),
    listPRs: vi.fn(async (_root: string): Promise<{ ok: boolean; prs: unknown[] }> => ({ ok: true, prs: [] })),
    prDiff: vi.fn(async (_root: string, _number: number) => ({ ok: true, files: ['readmes/guide.md'], diff: '' })),
    prFileDiff: vi.fn(async (_root: string, _number: number, _path: string) => ({ ok: true, lines: [{ type: 'removed', content: 'Open at 9.' }, { type: 'added', content: 'Open at 8.' }] })),
    prFileContent: vi.fn(async (_root: string, _number: number, _path: string) => ({ ok: true, content: '# Guide' })),
    latestReview: vi.fn(async (_root: string, _number: number) => ({ ok: true, review: null })),
    reviewPR: vi.fn(async (_root: string, _number: number, _event: string, _body: string): Promise<{ ok: boolean; error?: string }> => ({ ok: true })),
    reviewRequestCount: vi.fn(async (_root: string, _login: string) => ({ ok: true, count: 0 })),
    checkMerged: vi.fn(async () => world.merged ? { ok: true, merged: true, branch: world.merged } : { ok: true, merged: false }),
    listAdoptableBranches: vi.fn(async () => ({
      ok: true, branches: Object.keys(world.branches).filter(b => b !== 'main').map(name => ({ name, isRemoteOnly: false })),
    })),
  }

  const drafts = {
    list: vi.fn(async () => ({
      ok: true,
      folders: [
        ...[...world.folders].map(branch => ({ branch, folder: folderOf(branch) })),
        ...(world.current === 'main' ? [] : [{ branch: world.current, folder: ROOT }]),
      ],
    })),
    open: vi.fn(async (_home: string, branch: string): Promise<{ ok: boolean; error?: string; folder?: string }> => {
      if (branch === 'main') {
        // A draft that was open in the system's own folder moves out, with its unsaved changes.
        if (world.current !== 'main') world.folders.add(world.current)
        world.current = 'main'
        return { ok: true, folder: ROOT }
      }
      if (branch === world.current) return { ok: true, folder: ROOT }
      world.branches[branch] ??= { ...LIVE }
      world.folders.add(branch)
      return { ok: true, folder: folderOf(branch) }
    }),
    create: vi.fn(async (_home: string, name: string) => {
      const branch = draftBranch(name)
      world.branches[branch] = { ...world.branches.main }
      world.folders.add(branch)
      return { ok: true, branch, folder: folderOf(branch), pulled: true }
    }),
    moveChanges: vi.fn(async (_home: string, name: string) => {
      const branch = draftBranch(name)
      world.saved[branch] = { ...savedAt(ROOT) }
      world.branches[branch] = { ...world.branches.main }
      world.branches.main = { ...savedAt(ROOT) }
      world.folders.add(branch)
      return { ok: true, branch, folder: folderOf(branch) }
    }),
    bringIn: vi.fn(async (_folder: string, _apply: boolean) => {
      const update = world.update
      if (update.state === 'updated') world.update = { state: 'current' }
      return { ok: true, update }
    }),
    clash: vi.fn(async (_folder: string): Promise<{ ok: boolean; error?: string; clash?: Clash }> => ({ ok: true, clash: world.clash })),
    settle: vi.fn(async (_folder: string, _of: unknown, _choices: ClashChoice[]): Promise<{ ok: boolean; changedAgain?: boolean; error?: string }> => {
      world.update = { state: 'current' }
      return { ok: true }
    }),
    findCloudWork: vi.fn(async (_home: string, _work: CloudWork[]): Promise<{ ok: boolean; found: FoundWork[] }> => ({ ok: true, found: [] })),
    putAway: vi.fn(async (_home: string, branch: string): Promise<{ ok: boolean; error?: string }> => {
      world.folders.delete(branch)
      delete world.saved[branch]
      return { ok: true }
    }),
  }

  const api = {
    fs,
    git,
    drafts,
    claude: {
      installed: vi.fn(async () => ({ desktop: true, terminal: false })),
      open: vi.fn(async (_folder: string, _which: string, _text: string): Promise<{ ok: boolean; missing?: boolean; error?: string }> => ({ ok: true })),
      startInCloud: vi.fn(async (_folder: string, _request: string, _path?: string): Promise<{ ok: boolean; error?: string; id?: string }> => ({ ok: true, id: 'abc123abc123' })),
      showFolder: vi.fn(async (_folder: string) => ({ ok: true })),
    },
    dialog: { selectFolder: vi.fn(async (): Promise<{ ok: boolean; path?: string }> => ({ ok: true, path: ROOT })) },
    auth: { identity: vi.fn(async () => ({ identity: { login: 'casey', name: 'Casey Lin', avatarUrl: '' } })) },
    system: {
      read: vi.fn(async (folder: string) => ({ ok: true, id: null as string | null, name: null, about: null as SystemAbout | null, system: readSystem(filesAt(folder)) })),
      search: vi.fn(async (folder: string, query: string) => ({
        ok: true, hits: Object.entries(filesAt(folder)).flatMap(([path, text]) => text.toLowerCase().includes(query.toLowerCase()) ? [{ path, line: text.trim() }] : []),
      })),
      planning: vi.fn(async (_folder: string) => ({ ok: true, planning: planning() })),
      work: vi.fn(async (_folder: string): Promise<{ ok: boolean; projects: Project[]; published: Published[]; drafts: LocalDraft[] }> => ({ ok: true, projects: [], published: [], drafts: [] })),
      draftChanges: vi.fn(async (_folder: string): Promise<{ ok: boolean; changes: Omit<DraftReadRequest, 'title'> | null }> => ({ ok: true, changes: null })),
      reviewCheck: vi.fn(async (_folder: string, _number: number): Promise<{ ok: boolean; error?: string; check?: Pick<SubmitCheck, 'files' | 'checks' | 'found'> }> => ({ ok: true, check: { files: [], checks: [], found: [] } })),
      standards: vi.fn(async (_folder: string) => ({ ok: true, standards: {} })), submitCheck: vi.fn(async (folder: string): Promise<{ ok: boolean; error?: string; check?: SubmitCheck }> => ({ ok: true, check: { files: Object.entries(filesAt(folder)).filter(([f, text]) => world.branches.main[f] !== text).map(([path]) => ({ path, change: path in world.branches.main ? 'changed' as const : 'added' as const })), plan: null, checks: [], found: [] } })), capabilities: vi.fn(async () => ({ ok: true, isGitRepo: true, connected: true })) },
    // A company without a server. fakeServer.ts has one.
    server: { ask: vi.fn(async (_call: string, ..._args: unknown[]): Promise<unknown> => ({ ok: false, reason: 'not_connected', error: 'Atlas isn’t connected to a server yet.' })), listen: vi.fn(async () => {}), onLive: vi.fn(() => () => {}) },
    company: { team: vi.fn(async (): Promise<CompanyTeam | null> => null) },
    github: { collaborators: vi.fn(async () => ({ ok: true, collaborators: [{ login: 'riley', name: 'Riley' }] })) },
    diagnostics: { log: vi.fn() },
    app: { waitingPage: vi.fn(async (): Promise<string | null> => null), onPageWaiting: vi.fn(() => () => {}) },
  }
  return { api, world }
}
