import { readProperties } from '../system/readSystem'

/** A folder, or a single document, in a system's work folder. */
export interface Project {
  /** Its folder or document, by its path inside the system. */
  path: string
  /** The document to open: the project's readme, or the first one found. */
  open: string
  name: string
  owner: string | null
  /** Set when the project says it's paused or finished. Otherwise it's in progress. */
  state: 'paused' | 'done' | 'planned' | null
  /** False while the project itself says it's a draft or still waiting for a yes. */
  approved: boolean
  /** The last published change, as an ISO date. Null when nothing is known. */
  changedAt: string | null
}

/** A change that reached the Live Version. */
export interface Published {
  id: string
  title: string
  by: string
  at: string
  files: string[]
}

/** A draft that has a folder on this computer. */
export interface LocalDraft {
  branch: string
  files: string[]
  /** The last time anything in it changed, as an ISO date. Null for a draft with no changes yet. */
  changedAt: string | null
}

const PROJECT = /^(work\/(?:[^/]+\/)?projects\/(?!readme\.md$)[^/]+)(?:\/(.+))?$/i
const FIRST = [/^readme\.md$/i, /^pitch\.md$/i, /^plan\.md$/i, /^[^/]+\.md$/i, /\.md$/i]

/** The project a file is part of. Finished work in folders that start with a dot or underscore is left out. */
export function projectOf(path: string): string | null {
  const found = PROJECT.exec(path)?.[1]
  return found && !/\/[._][^/]*$/.test(found) ? found : null
}

/** Group a system's files into its projects, with the document each one opens on. */
export function findProjects(files: string[]): { path: string; open: string }[] {
  const inside = new Map<string, string[]>()
  for (const file of files) {
    const project = projectOf(file)
    if (project) inside.set(project, [...inside.get(project) ?? [], file])
  }
  return [...inside].flatMap(([path, all]) => {
    if (all.length === 1 && all[0] === path) return /\.md$/i.test(path) ? [{ path, open: path }] : []
    const open = FIRST.flatMap((kind) => all.find((f) => kind.test(f.slice(path.length + 1))) ?? [])[0]
    return open ? [{ path, open }] : []
  })
}

/** Who owns a project and whether it's still going, from its first document. */
export function readProject(source: string): Pick<Project, 'owner' | 'state' | 'approved'> {
  const { properties, body } = readProperties(source)
  const say = (key: string): string => {
    const own = properties[key]
    if (typeof own === 'string' && own.trim()) return own.trim()
    return new RegExp(`(?:^|[·|])\\s*(?:\\*\\*)?${key}s?:(?:\\*\\*)?[ \\t]*([^·|*\\n]+)`, 'im').exec(body.slice(0, 1500))?.[1].trim() ?? ''
  }
  const status = say('status').toLowerCase()
  return {
    owner: say('owner').replace(/\s*\(.*$/, '') || null,
    state: /^\W*(paused|on hold|parked)/.test(status) ? 'paused'
      : /^\W*(done|complete|completed|finished|shipped|stopped|cancell?ed)\b/.test(status) ? 'done'
      : /^\W*(planned|queued|later|not started|to shape|to do|to-do|needs shaping|shaped)\b/.test(status) ? 'planned' : null,
    approved: !/^\W*(draft|pitch|idea|proposed|proposal|scoping|pending|waiting|in review|for review|not approved|rejected|declined)\b/.test(status),
  }
}

/** Days without a change. */
export const daysSince = (at: string, now = Date.now()): number => Math.max(0, Math.floor((now - Date.parse(at)) / 86_400_000))

/** GitHub's own words around a title: “Add a guide (#12)” is “Add a guide”. */
export function publishedTitle(subject: string, body: string): string {
  const title = /^Merge pull request #\d+/.test(subject) ? body.split('\n').find((l) => l.trim())?.trim() || subject : subject
  return title.replace(/\s*\(#\d+\)$/, '')
}
