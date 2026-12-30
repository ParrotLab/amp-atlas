import {
  BREAKTHROUGH_STATUS, GOING, isoDate, nextStep, partOf, STATUS, STATUSES, summaryOf, TASK_STATUSES, WHOLE_COMPANY,
  type StatusId, type Breakthrough, type LinkedDraft, type PlannedProject, type PlanUpdate,
} from '../../shared/planning/planning'
import type { MetricSummary } from '../../shared/metrics'
import { keyOf } from '../utils/draftProject'
import { nameOf, type OpenSystem, type WholeCompany } from '../hooks/useEverySystem'
import type { PillTone } from '../ui/Pill'
import type { AllWork, PublishedItem, WorkItem } from '../utils/workItems'

/** A system something belongs to. `open` is null for one this person can't open. */
export interface PlanPlace { name: string; open: OpenSystem | null }

export interface ProjectPlan extends PlannedProject { key: string; system: OpenSystem; places: PlanPlace[] }
export interface BreakthroughPlan extends Breakthrough {
  key: string; system: OpenSystem; places: PlanPlace[]
  /** The metric behind its number, when a system measures it. */
  live?: { summary: MetricSummary; system: OpenSystem } | null
}
/** Everything as it is in the Live Version. `mine` is how this person's own drafts have it, the newest draft first. */
export interface AllPlans { projects: ProjectPlan[]; breakthroughs: BreakthroughPlan[]; mine: { projects: ProjectPlan[]; breakthroughs: BreakthroughPlan[] } }

const same = (a: string, b: string | null | undefined): boolean => !!b && a.trim().toLowerCase() === b.trim().toLowerCase()

/** The systems something belongs to. Empty means the whole company. */
export function placesOf(whole: WholeCompany, item: { systems: string[] | null; system: OpenSystem }): PlanPlace[] {
  if (!item.systems) return [{ name: item.system.name, open: item.system }]
  if (item.systems.some(s => /^(whole )?company$|^none$/i.test(s))) return []
  return item.systems.map(name => {
    const open = whole.systems.find(s => [s.id, s.companyId, s.name].some(known => same(name, known))) ?? null
    return { name: open?.name ?? name, open }
  })
}

/** Today where the person is, as an ISO date. */
export function today(now = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

const asDate = (iso: string): Date => new Date(`${iso}T12:00:00`)
/** “January 5”, with the year when it isn't this one. */
export function longDate(iso: string, now = new Date()): string {
  const date = asDate(iso)
  return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
}
export function shortDate(iso: string, now = new Date()): string {
  const date = asDate(iso)
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
}
/** Whole days from one ISO date to another. */
export const daysBetween = (from: string, to: string): number => Math.round((asDate(to).getTime() - asDate(from).getTime()) / 86_400_000)

/** A project past its end date that isn't done. */
export const isOverdue = (p: PlannedProject, now = today()): boolean => p.phase === 'progress' && !!p.ends && p.ends < now

const TONES: Record<StatusId, PillTone> = {
  'to-shape': 'neutral', 'to-do': 'neutral', 'in-progress': 'brand', 'needs-help': 'bad', 'needs-changes': 'warning',
  'in-review': 'gate', complete: 'good', paused: 'neutral', stopped: 'neutral',
}
export const statusOf = (id: StatusId): { label: string; tone: PillTone } => ({ label: STATUS[id], tone: TONES[id] })
export const projectStatus = (p: PlannedProject): { label: string; tone: PillTone } => statusOf(p.status)

const going = (p: PlannedProject): boolean => p.phase === 'progress' && p.status !== 'paused'
/** Why someone should look at a project, besides its status: it's past its end date, or its latest update says it's not going well. */
export function concern(p: PlannedProject, now = today()): { label: string; tone: PillTone } | null {
  if (!going(p)) return null
  const said = p.latest?.going
  if (isOverdue(p, now)) return { label: `Ended ${shortDate(p.ends!)}`, tone: 'bad' }
  return said === 'stuck' ? { label: GOING.stuck, tone: 'bad' } : said === 'at-risk' ? { label: GOING['at-risk'], tone: 'warning' } : null
}

export const breakthroughStatus = (b: Breakthrough): { label: string; tone: PillTone } =>
  b.phase === 'completed' ? { label: BREAKTHROUGH_STATUS.completed, tone: 'good' } : b.phase === 'planned' ? { label: BREAKTHROUGH_STATUS.planned, tone: 'neutral' }
    : b.paused ? { label: BREAKTHROUGH_STATUS.paused, tone: 'neutral' } : { label: BREAKTHROUGH_STATUS.progress, tone: 'brand' }

export type GroupBy = 'status' | 'system' | 'breakthrough' | 'owner'
export interface PlanGroup { name: string; place: OpenSystem | null; projects: ProjectPlan[] }

/** Every status, in ClickUp's order. The two that ClickUp doesn't have only show when a project uses them. */
export const byStatus = (projects: ProjectPlan[]): PlanGroup[] => STATUSES
  .map(id => ({ name: STATUS[id], place: null, projects: projects.filter(p => p.status === id), extra: id === 'paused' || id === 'stopped' }))
  .filter(g => !g.extra || g.projects.length).map(({ name, place, projects }) => ({ name, place, projects }))

export function groupProjects(projects: ProjectPlan[], by: GroupBy, plans: AllPlans, whole: WholeCompany): PlanGroup[] {
  if (by === 'status') return byStatus(projects).filter(g => g.projects.length)
  const groups = new Map<string, PlanGroup>()
  if (by === 'owner') {
    // Something two people own is under both of them.
    for (const p of projects) for (const name of p.owners.length ? new Set(p.owners.map(o => nameIn(whole, o))) : ['No owner']) {
      const group = groups.get(name) ?? { name, place: null, projects: [] }
      group.projects.push(p)
      groups.set(name, group)
    }
    return [...groups.values()].sort((a, b) => Number(a.name === 'No owner') - Number(b.name === 'No owner') || a.name.localeCompare(b.name))
  }
  for (const p of projects) {
    const part = plans.breakthroughs.find(b => partOf(p, b))
    const name = by === 'breakthrough' ? part?.title ?? p.breakthrough ?? 'No breakthrough'
      : p.places.length > 1 ? 'Across systems' : p.places[0]?.name ?? WHOLE_COMPANY
    const group = groups.get(name) ?? { name, place: by === 'system' && p.places.length === 1 ? p.places[0].open : null, projects: [] }
    group.projects.push(p)
    groups.set(name, group)
  }
  if (by === 'breakthrough') {
    const place = (g: PlanGroup) => { const at = plans.breakthroughs.findIndex(b => b.title === g.name); return at < 0 ? g.name === 'No breakthrough' ? 1000 : 999 : at }
    return [...groups.values()].sort((a, b) => place(a) - place(b) || a.name.localeCompare(b.name))
  }
  const last = (g: PlanGroup) => ['Across systems', WHOLE_COMPANY].indexOf(g.name)
  return [...groups.values()].sort((a, b) => last(a) - last(b) || a.name.localeCompare(b.name))
}

/** Whether an owner, written as a name or a username, is this person. */
export function isPerson(whole: WholeCompany, written: string, login: string): boolean {
  const name = nameOf(whole.people, login)
  return same(written, login) || same(written, name) || same(written, name.split(' ')[0])
}

/** The full name of an owner, however they're written. */
export const nameIn = (whole: WholeCompany, written: string): string => whole.people.find(p => isPerson(whole, written, p.login))?.name ?? written

/** Whether something is this person's. */
export const ownedBy = (whole: WholeCompany, item: { owners: string[] }, login: string): boolean => item.owners.some(o => isPerson(whole, o, login))

/** How many projects in progress someone owns. */
export const activeFor = (whole: WholeCompany, plans: AllPlans, owner: string): number => {
  const login = whole.people.find(p => isPerson(whole, owner, p.login))?.login
  return plans.projects.filter(p => going(p) && p.owners.some(o => same(o, owner) || (!!login && isPerson(whole, o, login)))).length
}

/** A draft's place in the record of a project's work. */
export type ProjectDraft =
  | { kind: 'open'; key: string; title: string; item: WorkItem }
  | { kind: 'published'; key: string; title: string; item: PublishedItem }
  /** Linked by someone, but not in progress on this computer or in review. It may be published already. */
  | { kind: 'linked'; key: string; title: string; link: LinkedDraft; system: OpenSystem }

const touches = (project: ProjectPlan, paths: string[]): boolean => paths.some(f => f === project.path || f.startsWith(`${project.path}/`))

/** How a draft in another system says which project it's for. */
export const projectKey = (project: ProjectPlan): string => keyOf({ system: project.system.companyId ?? project.system.id, path: project.path })

/** The drafts that are a project's work: the ones that change its files, and the ones linked to it. Newest first. */
export function draftsOf(project: ProjectPlan, work: AllWork, whole: WholeCompany): ProjectDraft[] {
  const systemOf = (link: LinkedDraft) => link.system ? whole.systems.find(s => [s.id, s.companyId, s.name].some(known => same(link.system!, known))) : project.system
  const linkTo = (item: WorkItem) => project.linkedDrafts.find(l => l.branch === item.branch && systemOf(l)?.id === item.system.id)
  const open = work.items.filter(i => linkTo(i) || (i.project && i.project === projectKey(project)) || (i.system.id === project.system.id && touches(project, i.paths)))
    .map((item): ProjectDraft => ({ kind: 'open', key: item.key, title: item.title, item }))
  const linked = project.linkedDrafts.flatMap((link): ProjectDraft[] => {
    const system = systemOf(link)
    return !system || work.items.some(i => i.system.id === system.id && i.branch === link.branch) ? [] : [{ kind: 'linked', key: `${system.id} ${link.branch}`, title: link.title, link, system }]
  })
  const published = work.published.filter(p => p.system.id === project.system.id && touches(project, p.files) && !linked.some(l => same(l.title, p.title)))
    .map((item): ProjectDraft => ({ kind: 'published', key: item.key, title: item.title, item }))
  return [...open, ...linked, ...published]
}

/** A folder name for something new. */
export const slugOf = (name: string): string => name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60).replace(/-+$/, '')

/** The name of the system's repo, which is its folder's name. */
export const repoOf = (system: OpenSystem): string => system.folder.split(/[\\/]/).filter(Boolean).pop() ?? system.name

const said = (update: PlanUpdate): string => [update.status, ...update.says.map(s => s.label ? `${s.label}: ${s.text}` : s.text)].filter(Boolean).join('. ').replace(/\.\. /g, '. ')

const RULES = (path: string, isProject: boolean) => [
  'How we work:',
  '- Never change the Live Version (the main branch) directly. Keep going in the open draft that fits, or start a new branch from main in its own folder.',
  ...(isProject ? [
    `- When you start a new branch, link it to this project: add a small file at ${path}/drafts/<short-name>.md with the lines “---”, “draft: <branch name>”, “title: <what it does>”, “---”.`,
    `- When something moves, add an entry at the top of ${path}/updates.md with today’s date as its heading, then **Status:** (On track, At risk or Stuck), **What changed:** and **Next:**.`,
    `- The project’s tasks are in ${path}/tasks.md. Each one is a “## Task” heading, then the lines **Status:** (${TASK_STATUSES.map(s => STATUS[s]).join(', ')}), **Owner:**, **Start:** and **Due:** (dates like 2027-01-08), then what it is. Keep them up to date as you work.`,
    '- The project’s status, end date and other properties are at the top of its main document. To ask for more time, change “ends” and say why in the update.',
  ] : []),
  '- Ask me before you send anything for approval, and never publish it yourself.',
]

/** Everything Claude needs to pick a project up, ready to paste. */
export function projectForClaude({ project, breakthrough, plan, drafts }: { project: ProjectPlan; breakthrough: BreakthroughPlan | undefined; plan: string; drafts: ProjectDraft[] }): string {
  const { path, from, latest } = project
  const inside = (name: string) => project.files.find(f => f.toLowerCase() === `${path}/${name}`.toLowerCase())
  const read = [...new Set([project.open, inside('pitch.md'), inside('plan.md'), inside('tasks.md'), inside('updates.md')].flatMap(f => f ?? []))]
  const open = drafts.flatMap(d => d.kind === 'open' ? [`- ${d.title} (branch ${d.item.branch} in ${repoOf(d.item.system)}, by ${d.item.by})`] : [])
  const next = nextStep(plan)
  return [
    `Work on the project “${project.title}” in ${repoOf(project.system)}.`,
    [`Folder on this computer: ${from.folder}`, ...(from.branch ? [`Its newest pitch, plan and updates are in the draft ${from.branch}, in that folder.`] : [])].join('\n'),
    ['Read these first:', ...read.map(f => `- ${f}`)].join('\n'),
    breakthrough && `It’s part of the breakthrough “${breakthrough.title}”: ${breakthrough.path} in ${repoOf(breakthrough.system)}.`,
    latest && `Latest update, ${latest.heading}: ${said(latest)}`,
    next && `Next in the plan: ${next}`,
    open.length ? ['Open drafts:', ...open].join('\n') : 'There are no open drafts yet.',
    RULES(path, path !== project.open).join('\n'),
  ].filter(Boolean).join('\n\n')
}

export function breakthroughForClaude(b: BreakthroughPlan, projects: ProjectPlan[]): string {
  return [
    `Help me with the breakthrough “${b.title}” in ${repoOf(b.system)}.`,
    [`Folder on this computer: ${b.from.folder}`, `Read this first: ${b.path}`].join('\n'),
    b.now || b.target ? `The number: ${[b.now && `${b.now} now`, b.target && `${b.target} is the target`, b.by && `by ${b.by}`].filter(Boolean).join(', ')}.${b.measure ? ` ${b.measure}` : ''}` : null,
    projects.length ? ['Its projects:', ...projects.map(p => `- ${p.title} (${projectStatus(p).label}): ${p.path} in ${repoOf(p.system)}`)].join('\n') : 'It has no projects yet.',
    RULES(b.path, false).join('\n'),
  ].filter(Boolean).join('\n\n')
}

/** What work on a project has to know about it, after the request itself. */
export const aboutProject = (project: ProjectPlan): string => [
  `It’s part of the project “${project.title}”: ${project.path} in ${repoOf(project.system)}. Read its pitch, plan and latest update first.`,
  RULES(project.path, project.path !== project.open).join('\n'),
].join('\n\n')

/** One part of a plan, for a person's own Claude. */
export const partForClaude = (project: ProjectPlan, part: string): string => `Do this part of the plan:\n${part.trim()}\n\n${aboutProject(project)}`

/** A leadership meeting's brief. `item` is set while it's still a draft. */
export interface Brief { date: string; path: string; system: OpenSystem; item: WorkItem | null }

/**
 * The briefs in a system's files and in open drafts, newest first. One that's published opens in the Live Version,
 * even when a draft that nobody deleted still has it.
 */
export function findBriefs(system: OpenSystem, folder: string, files: string[], items: WorkItem[]): Brief[] {
  const dated = (path: string) => path.startsWith(`${folder}/`) && !path.slice(folder.length + 1).includes('/') && /\.md$/i.test(path) ? isoDate(path.slice(folder.length + 1).replace(/\.md$/i, '')) : null
  const found = new Map<string, Brief>()
  for (const path of files) { const date = dated(path); if (date && !found.has(path)) found.set(path, { date, path, system, item: null }) }
  for (const item of items) if (item.system.id === system.id) {
    for (const path of item.paths) { const date = dated(path); if (date && !found.has(path)) found.set(path, { date, path, system, item }) }
  }
  return [...found.values()].sort((a, b) => b.date.localeCompare(a.date))
}

/** The published brief that's this week's, until eight days after its meeting, and the next one while it's being written. */
export function briefsNow(briefs: Brief[], now = today()): { current: Brief | null; next: Brief | null } {
  const current = briefs.find(b => !b.item) ?? null
  const next = briefs.find(b => b.item && b.date >= now && (!current || b.date > current.date)) ?? null
  return { current: current && daysBetween(current.date, now) <= 8 ? current : null, next }
}

export { summaryOf }
