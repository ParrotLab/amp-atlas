import {
  GOING, isoDate, nextStep, partOf, summaryOf, WHOLE_COMPANY,
  type Breakthrough, type LinkedDraft, type PlannedProject, type PlanUpdate,
} from '../../shared/planning/planning'
import { keyOf } from '../utils/draftProject'
import { nameOf, type OpenSystem, type WholeCompany } from '../hooks/useEverySystem'
import type { PillTone } from '../ui/Pill'
import type { AllWork, PublishedItem, WorkItem } from '../utils/workItems'

/** A system something belongs to. `open` is null for one this person can't open. */
export interface PlanPlace { name: string; open: OpenSystem | null }

export interface ProjectPlan extends PlannedProject { key: string; system: OpenSystem; places: PlanPlace[] }
export interface BreakthroughPlan extends Breakthrough { key: string; system: OpenSystem; places: PlanPlace[] }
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

/** A project past its end date that nobody has finished, extended or stopped. */
export const isOverdue = (p: PlannedProject, now = today()): boolean => p.phase === 'progress' && !!p.ends && p.ends < now

/** The one word that says how a project is doing. */
export function projectStatus(p: PlannedProject, now = today()): { label: string; tone: PillTone } {
  if (p.phase === 'completed') return p.stopped ? { label: 'Stopped', tone: 'neutral' } : { label: 'Completed', tone: 'info' }
  if (p.state === 'paused') return { label: 'Paused', tone: 'neutral' }
  if (p.phase === 'planned') return { label: 'Planned', tone: 'neutral' }
  if (isOverdue(p, now)) return { label: `Ended ${shortDate(p.ends!)}`, tone: 'bad' }
  const going = p.latest?.going
  return going ? { label: GOING[going], tone: going === 'stuck' ? 'bad' : going === 'at-risk' ? 'warning' : 'good' } : { label: 'In progress', tone: 'brand' }
}

export const breakthroughStatus = (b: Breakthrough): { label: string; tone: PillTone } =>
  b.phase === 'completed' ? { label: 'Completed', tone: 'info' } : b.phase === 'planned' ? { label: 'Planned', tone: 'neutral' }
    : b.paused ? { label: 'Paused', tone: 'neutral' } : { label: 'In progress', tone: 'brand' }

/** Something a person has to decide about: it's stuck, at risk, or past its end date. */
export const needsAttention = (p: PlannedProject): boolean =>
  p.phase === 'progress' && p.state !== 'paused' && (isOverdue(p) || p.latest?.going === 'stuck' || p.latest?.going === 'at-risk')

export type GroupBy = 'system' | 'status' | 'breakthrough'
export interface PlanGroup { name: string; place: OpenSystem | null; projects: ProjectPlan[] }

/** The board's columns, and the groups when a list is by status. */
export const byStatus = (projects: ProjectPlan[]): PlanGroup[] => ([
  ['Needs attention', needsAttention],
  ['In progress', p => p.phase === 'progress' && !needsAttention(p)],
  ['Planned', p => p.phase === 'planned'],
  ['Completed', p => p.phase === 'completed'],
] as [string, (p: ProjectPlan) => boolean][]).map(([name, holds]) => ({ name, place: null, projects: projects.filter(holds) }))

export function groupProjects(projects: ProjectPlan[], by: GroupBy, plans: AllPlans): PlanGroup[] {
  if (by === 'status') return byStatus(projects).filter(g => g.projects.length)
  const groups = new Map<string, PlanGroup>()
  for (const p of projects) {
    const part = plans.breakthroughs.find(b => partOf(p, b))
    const name = by === 'breakthrough' ? part?.title ?? p.breakthrough ?? 'No breakthrough'
      : p.places.length > 1 ? 'Across systems' : p.places[0]?.name ?? WHOLE_COMPANY
    const group = groups.get(name) ?? { name, place: by === 'system' && p.places.length === 1 ? p.places[0].open : null, projects: [] }
    group.projects.push(p)
    groups.set(name, group)
  }
  const last = (g: PlanGroup) => ['Across systems', WHOLE_COMPANY, 'No breakthrough'].indexOf(g.name)
  return [...groups.values()].sort((a, b) => last(a) - last(b) || a.name.localeCompare(b.name))
}

/** Whether an owner, written as a name or a username, is this person. */
export function isPerson(whole: WholeCompany, written: string, login: string): boolean {
  const name = nameOf(whole.people, login)
  return same(written, login) || same(written, name) || same(written, name.split(' ')[0])
}

/** Everyone who can own something, by the name to write down. */
export const ownerNames = (whole: WholeCompany, now: string[]): string[] =>
  [...new Set([...now, ...whole.people.filter(p => !now.some(o => isPerson(whole, o, p.login))).map(p => p.name)])]

/** How many projects in progress someone owns. */
export const activeFor = (whole: WholeCompany, plans: AllPlans, owner: string): number => {
  const login = whole.people.find(p => isPerson(whole, owner, p.login))?.login
  return plans.projects.filter(p => p.phase === 'progress' && p.state !== 'paused' && p.owners.some(o => same(o, owner) || (!!login && isPerson(whole, o, login)))).length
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
    `- When something moves, add an entry at the top of ${path}/updates.md with today’s date as its heading, then **Status:**, **What changed:** and **Next:**.`,
  ] : []),
  '- Ask me before you send anything for approval, and never publish it yourself.',
]

/** Everything Claude needs to pick a project up, ready to paste. */
export function projectForClaude({ project, breakthrough, plan, drafts }: { project: ProjectPlan; breakthrough: BreakthroughPlan | undefined; plan: string; drafts: ProjectDraft[] }): string {
  const { path, from, latest } = project
  const inside = (name: string) => project.files.find(f => f.toLowerCase() === `${path}/${name}`.toLowerCase())
  const read = [...new Set([project.open, inside('pitch.md'), inside('plan.md'), inside('updates.md')].flatMap(f => f ?? []))]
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

/** The briefs in a system's files and in open drafts, newest first. */
export function findBriefs(system: OpenSystem, folder: string, files: string[], items: WorkItem[]): Brief[] {
  const dated = (path: string) => path.startsWith(`${folder}/`) && !path.slice(folder.length + 1).includes('/') && /\.md$/i.test(path) ? isoDate(path.slice(folder.length + 1).replace(/\.md$/i, '')) : null
  const found = new Map<string, Brief>()
  for (const item of items) if (item.system.id === system.id) {
    for (const path of item.paths) { const date = dated(path); if (date && !found.has(path)) found.set(path, { date, path, system, item }) }
  }
  for (const path of files) { const date = dated(path); if (date && !found.has(path)) found.set(path, { date, path, system, item: null }) }
  return [...found.values()].sort((a, b) => b.date.localeCompare(a.date))
}

export { summaryOf }
