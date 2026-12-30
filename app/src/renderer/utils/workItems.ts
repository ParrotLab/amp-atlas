import type { CompanyPerson } from '../../shared/company/about'
import { subSystemOf } from '../../shared/company/review'
import { daysSince, type LocalDraft, type Project, type Published } from '../../shared/work/work'
import { managerOf, nameOf, type OpenSystem, type WholeCompany } from '../hooks/useEverySystem'
import { humanize } from './draftName'
import { keyOf, projectIn } from './draftProject'
import { getDraft } from './draftStore'
import { classifyInboxPR } from './inboxClassify'
import { count } from './when'

export type WorkState = 'draft' | 'review' | 'changes' | 'ready'

type Review = Awaited<ReturnType<Window['api']['git']['listPRs']>>['prs'][number]

/** What was read about one system's work. */
export interface SystemWork {
  system: OpenSystem
  drafts: LocalDraft[]
  reviews: Review[]
  projects: Project[]
  published: Published[]
  /** GitHub couldn't be reached, so reviews may be missing. */
  offline: boolean
}

/** A draft on its way to being published. */
export interface WorkItem {
  key: string
  system: OpenSystem
  title: string
  branch: string
  /** Set once it was submitted for review. */
  number?: number
  /** Its page on GitHub, once it was submitted. */
  url?: string
  state: WorkState
  /** Days since the last change, once that's more than the company allows. */
  stalledFor: number | null
  subSystems: string[]
  files: number
  /** The files it changes, by their path in the system. */
  paths: string[]
  by: string
  mine: boolean
  /** The next step is this person's. */
  needsMe: boolean
  /** Names of the people who still have to look at it. */
  waitingOn: string[]
  changedAt: string | null
  /** There's a folder with it on this computer. */
  here: boolean
  /** The project it says it's for, as “system/path”, when that's in another system. */
  project: string | null
}

export interface ProjectItem extends Project {
  key: string
  system: OpenSystem
  subSystem: string | null
  drafts: number
  /** Days since the last change, for a project that's still going and past the company's limit. */
  stalledFor: number | null
}

export interface PublishedItem extends Published { key: string; system: OpenSystem; subSystems: string[] }

export interface AllWork {
  items: WorkItem[]
  projects: ProjectItem[]
  published: PublishedItem[]
  offline: boolean
}

export const subSystemName = (system: OpenSystem, id: string | null): string | null =>
  system.contents.subSystems.find(s => s.id === id)?.name ?? null

/** Where some work sits, such as “Kitchen › Baking”. */
export function placeOf(system: OpenSystem, subSystems: string[]): string {
  const names = subSystems.flatMap(id => subSystemName(system, id) ?? [])
  if (names.length > 2) return `${system.name} › ${names.length} sub-systems`
  return names.length ? `${system.name} › ${names.join(' and ')}` : system.name
}

/** The sub-systems some files belong to. */
function subSystemsOf(system: OpenSystem, files: string[]): string[] {
  const config = { subSystems: system.about?.subSystems ?? system.contents.subSystems.map(s => ({ ...s, alsoCalled: [] })) }
  return [...new Set(files.flatMap(f => subSystemOf(f, system.contents, config) ?? []))]
}

const newest = (a: { changedAt: string | null }, b: { changedAt: string | null }): number =>
  (b.changedAt ? Date.parse(b.changedAt) : 0) - (a.changedAt ? Date.parse(a.changedAt) : 0)

/** Put every draft, review and project in one shape, for the pages that show work. */
export function allWork(whole: WholeCompany, read: SystemWork[], me: { login: string; name: string }, now = Date.now()): AllWork {
  const limit = whole.stalledAfterDays
  const stalled = (at: string | null) => {
    const days = at ? daysSince(at, now) : 0
    return days >= limit ? days : null
  }
  const items: WorkItem[] = []
  const projects: ProjectItem[] = []
  const published: PublishedItem[] = []

  for (const { system, drafts, reviews, ...more } of read) {
    for (const r of reviews) {
      const here = drafts.find(d => d.branch === r.headRefName)
      const inbox = classifyInboxPR(r, me.login)
      const state: WorkState = r.draft ? 'draft' : r.reviewState === 'approved' ? 'ready' : r.reviewState === 'changes_requested' ? 'changes' : 'review'
      const changedAt = [r.updatedAt, here?.changedAt].flatMap(at => at ?? []).sort((a, b) => Date.parse(b) - Date.parse(a))[0] ?? r.createdAt
      const mine = r.author.login === me.login
      items.push({
        key: `${system.id} #${r.number}`, system, title: r.title, branch: r.headRefName, number: r.number, url: r.url, state, changedAt, mine,
        stalledFor: stalled(changedAt), subSystems: subSystemsOf(system, r.files), files: r.changedFiles, paths: r.files,
        by: nameOf(whole.people, r.author.login),
        needsMe: !r.draft && (inbox.tab === 'review' || (mine && (state === 'ready' || state === 'changes'))),
        waitingOn: state === 'review' ? r.requestedReviewers.map(l => nameOf(whole.people, l)) : [], here: !!here,
        project: projectIn(r.body),
      })
    }
    for (const d of drafts) {
      if (reviews.some(r => r.headRefName === d.branch)) continue
      const known = getDraft(system.id, d.branch)
      if (known?.state === 'archived') continue
      const changedAt = d.changedAt ?? known?.createdAt ?? null
      items.push({
        key: `${system.id} ${d.branch}`, system, title: known?.title || humanize(d.branch), branch: d.branch, state: 'draft', changedAt, mine: true,
        stalledFor: stalled(changedAt), subSystems: subSystemsOf(system, d.files), files: d.files.length, paths: d.files,
        by: me.name, needsMe: false, waitingOn: [], here: true, project: known?.project ? keyOf(known.project) : null,
      })
    }
    for (const p of more.projects) {
      projects.push({
        ...p, key: `${system.id} ${p.path}`, system, subSystem: subSystemsOf(system, [p.open])[0] ?? null,
        drafts: 0,
        stalledFor: p.state ? null : stalled(p.changedAt),
      })
    }
    for (const p of more.published) published.push({ ...p, by: nameOf(whole.people, p.by), key: `${system.id} ${p.id}`, system, subSystems: subSystemsOf(system, p.files) })
  }
  // A draft in another system can be part of a project too, so this waits for all of them.
  for (const p of projects) {
    p.drafts = items.filter(i => i.project === keyOf({ system: p.system.companyId ?? p.system.id, path: p.path })
      || (i.system.id === p.system.id && i.paths.some(f => f === p.path || f.startsWith(`${p.path}/`)))).length
  }
  return {
    items: items.sort(newest),
    projects: projects.sort(newest),
    published: published.sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
    offline: read.some(r => r.offline),
  }
}

export const STATE_LABEL: Record<WorkState, string> = { draft: 'Draft', review: 'In review', changes: 'Changes asked', ready: 'Ready to publish' }

/** Every sub-system a person runs. Whoever runs a system runs its sub-systems too, except the ones given to somebody else. */
export function subSystemsRunBy(whole: WholeCompany, login: string): { system: OpenSystem; id: string }[] {
  return whole.systems.flatMap(system => system.contents.subSystems
    .filter(s => login && managerOf(system, s.id)?.toLowerCase() === login.toLowerCase())
    .map(s => ({ system, id: s.id })))
}

/** Everything a person runs: whole systems, and sub-systems in systems someone else runs. */
export function runBy(whole: WholeCompany, login: string): { system: OpenSystem; subSystem: string | null }[] {
  const same = (who: string | null) => !!who && !!login && who.toLowerCase() === login.toLowerCase()
  return whole.systems.flatMap((system): { system: OpenSystem; subSystem: string | null }[] => same(system.about?.manager ?? null)
    ? [{ system, subSystem: null }]
    : system.contents.subSystems.filter(s => same(managerOf(system, s.id))).map(s => ({ system, subSystem: s.id })))
}

export const ROLE = { admin: 'Admin', manager: 'Manager', user: 'User' } as const

/** What someone runs, such as “Kitchen and 2 sub-systems”. */
export function runsWhat(whole: WholeCompany, person: CompanyPerson): string {
  const all = runBy(whole, person.login)
  const systems = all.filter(r => !r.subSystem).map(r => r.system.name)
  const subs = all.filter(r => r.subSystem).length
  return [systems.length > 2 ? count(systems.length, 'system') : systems.join(' and '), subs && count(subs, 'sub-system')].filter(Boolean).join(' and ')
}
