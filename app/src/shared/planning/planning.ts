import { readProperties } from '../system/readSystem'
import type { Project } from '../work/work'
import { readTasks, type PlanTask } from './tasks'

/** How a project is going, from its latest update. */
export type Going = 'on-track' | 'at-risk' | 'stuck'
export const GOING: Record<Going, string> = { 'on-track': 'On track', 'at-risk': 'At risk', stuck: 'Stuck' }

/** Which of the lists on the Planning page something is in. */
export type Phase = 'progress' | 'planned' | 'completed'

/** What a project or task can say its status is: ClickUp's words, in ClickUp's order. Only a project can be paused or stopped. */
export const STATUS = {
  'to-shape': 'To shape', 'to-do': 'To do', 'in-progress': 'In progress', 'needs-help': 'Needs help', 'needs-changes': 'Needs changes',
  'in-review': 'In review', complete: 'Complete', paused: 'Paused', stopped: 'Stopped',
} as const
export type StatusId = keyof typeof STATUS
export const STATUSES = Object.keys(STATUS) as StatusId[]
export const TASK_STATUSES: StatusId[] = STATUSES.filter((s) => s !== 'paused' && s !== 'stopped')

/** What a breakthrough can say its status is. */
export const BREAKTHROUGH_STATUS = { planned: 'Proposed', progress: 'In progress', paused: 'Paused', completed: 'Done' } as const
/** How far a breakthrough that asks a question is from its answer. People can write their own words too. */
export const ANSWERS = ['No answer yet', 'Looks like yes', 'Looks like no', 'Yes', 'No']

/** The status some words mean, including the ones from before Atlas used ClickUp's. Null when nothing is written. */
export function readStatus(written: string | null | undefined): StatusId | null {
  const word = (written ?? '').toLowerCase().replace(/^\W+/, '')
  if (!word) return null
  const kinds: [StatusId, RegExp][] = [
    ['stopped', /\bstopped\b|\bcancell?ed\b/],
    ['paused', /^(paused|on hold|parked)/],
    ['complete', /^(done|completed?|finished|shipped|closed)\b/],
    ['needs-help', /^(needs help|blocked|stuck)/],
    ['needs-changes', /^(needs changes|changes (asked|requested))/],
    ['in-review', /^(in|for) review/],
    ['to-shape', /needs shaping|^(to shape|proposed|proposal|draft|pitch|idea|scoping|pending|waiting|not approved|rejected|declined)\b/],
    ['to-do', /^(to[ -]?do|planned|shaped|queued|later|not started)\b/],
  ]
  return kinds.find(([, says]) => says.test(word))?.[0] ?? 'in-progress'
}
const phaseOf = (status: StatusId): Phase =>
  status === 'complete' || status === 'stopped' ? 'completed' : status === 'to-shape' || status === 'to-do' ? 'planned' : 'progress'

/** The steps a project goes through. */
export const STAGES = ['Kickoff', 'Clear Picture', 'Realistic Design', 'AI-ify', 'Structured Feedback', 'Team Rollout']

/** What “systems” says when something belongs to the whole company. */
export const WHOLE_COMPANY = 'Company'

export interface PlanLink { name: string; url: string }

/** One entry in a project's updates. */
export interface PlanUpdate {
  /** An ISO date. Null when its heading isn't one. */
  date: string | null
  heading: string
  status: string | null
  going: Going | null
  confirmedBy: string | null
  /** Everything it says, besides its status and who confirmed it. A line without a label is plain text. */
  says: { label: string | null; text: string }[]
  /** The same as Markdown, with its lists, tables and links as they were written. */
  body: string
}

/** Where something in a system was read. */
export interface ReadFrom {
  /** The draft it's in. Null when it's the Live Version. */
  branch: string | null
  folder: string
}

/** What breakthroughs and projects both have. */
interface Planned {
  title: string
  /** Names or GitHub usernames, as they're written. */
  owners: string[]
  /** The systems it names. Null when it names none, so it belongs to the one it's kept in. */
  systems: string[] | null
  links: PlanLink[]
  from: ReadFrom
}

/** A draft that someone linked to a project. Each link is a small file of its own, so two people can add one at the same time. */
export interface LinkedDraft { path: string; branch: string; title: string; system: string | null; by: string | null; started: string | null }

export interface PlannedProject extends Project, Planned {
  phase: Phase
  status: StatusId
  /** What it is, in a sentence. */
  description: string | null
  /** Someone wrote down who owns it, how it's going or what it's for. Many older folders say nothing. */
  setUp: boolean
  breakthrough: string | null
  stage: string | null
  started: string | null
  ends: string | null
  latest: PlanUpdate | null
  tasks: PlanTask[]
  linkedDrafts: LinkedDraft[]
  /** Its Markdown files, by their path in the system. */
  files: string[]
}

export interface Breakthrough extends Planned {
  /** Its document. */
  path: string
  /** Its folder's name, which is how projects say they're part of it. */
  id: string
  phase: Phase
  paused: boolean
  quarter: string | null
  nextCheck: string | null
  /** The number it's about, as people write it, such as “72%”. */
  now: string | null
  target: string | null
  by: string | null
  /** What the number counts, and where it comes from. */
  measure: string | null
  /** A number Atlas already measures, as “system/metric”. It takes the place of `now`. */
  metric: string | null
  /** Where it goes among the others, as written in its document. */
  order: number | null
  /** It asks something instead of aiming for a number. */
  question: boolean
  /** What's known so far, when it asks something. */
  answer: string | null
}

export interface Plans { projects: PlannedProject[]; breakthroughs: Breakthrough[] }

/** Everything the Planning pages need from one system. `mine` is how this person's own drafts have it, the newest draft first. */
export interface SystemPlanning extends Plans { mine: Plans }

const text = (value: unknown): string | null =>
  (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '') || null
/** Lists are written both as “a, b” and as a list. */
export const list = (value: unknown): string[] =>
  (Array.isArray(value) ? value.map((v) => text(v) ?? '') : (text(value) ?? '').split(/,|\s+and\s+/)).map((v) => v.trim()).filter(Boolean)
/** An ISO date, whatever is written after it. */
export const isoDate = (value: unknown): string | null => /^\d{4}-\d{2}-\d{2}(?!\d)/.exec(text(value) ?? '')?.[0] ?? null
const same = (a: string, b: string): boolean => a.trim().toLowerCase() === b.trim().toLowerCase()

function readLinks(value: unknown): PlanLink[] {
  return (Array.isArray(value) ? value : [value]).flatMap((item): PlanLink[] => {
    const written = text(item) ?? ''
    const [, name, url] = /^\[(.+)\]\((https:\/\/[^\s)]+)\)$/.exec(written) ?? [undefined, written.replace(/^https:\/\/(www\.)?/, '').replace(/\/.*$/, ''), written]
    return /^https:\/\//.test(url) ? [{ name, url }] : []
  })
}
export const writeLink = ({ name, url }: PlanLink): string => `[${name.replace(/[[\]]/g, '').trim() || url}](${url.trim().replace(/\)/g, '%29')})`

/** The first heading, unless it's only a template's. */
export const titleOf = (body: string): string | null =>
  /^#\s+(.+?)\s*#*$/m.exec(body)?.[1].replace(/^(project\s+)?(pitch|plan|breakthrough|project)\s*[:–—-]\s*/i, '').replace(/[*_`]/g, '').trim() || null

function readGoing(status: string | null): Going | null {
  const word = status?.toLowerCase() ?? ''
  return /^\W*(stuck|blocked|off track)/.test(word) ? 'stuck' : /^\W*(at risk|watch|slipping|behind)/.test(word) ? 'at-risk' : /^\W*(on track|going well)/.test(word) ? 'on-track' : null
}

/** What a heading says when it's about the document, not the project. */
const GENERIC = /^(overview|braindump|brain dump|readme|project|pitch|plan|index|notes|summary|.*\b(master doc|template))$/i

/** A project's name: its heading when that says something, and otherwise its folder's name. */
function nameFrom(project: Project, body: string): string {
  const main = /^(readme|pitch|project)\.md$/i.test(project.open.split('/').pop()!) || project.open === project.path
  const title = main ? titleOf(body)?.replace(/\s*[–—-]\s*(project|project pitch|pitch|implementation plan|project index|build-out project)$/i, '') : null
  return title && !GENERIC.test(title) ? title : project.name
}

/** An update without the lines shown in other places, and with each label starting a paragraph of its own. */
function bodyOf(lines: string[]): string {
  const kept: string[] = []
  let skipping = false
  for (const line of lines) {
    const label = /^(?:[-*]\s+)?\*\*([^*]+?):?\*\*:?/.exec(line.trim())?.[1].trim() ?? null
    if (label !== null) skipping = same(label, 'Status') || same(label, 'Confirmed by')
    else if (!line.trim()) skipping = false
    if (skipping) continue
    if (label !== null && /^\*\*/.test(line) && kept.at(-1)?.trim()) kept.push('')
    kept.push(label && same(label, 'What changed') ? line.replace(/^.*?\*\*.+?\*\*:?\s*/, '') : line)
  }
  return kept.join('\n').replace(/\n{3,}/g, '\n\n').trim()
}

/** A project's updates, newest first. */
export function readUpdates(source: string): PlanUpdate[] {
  const updates = readProperties(source).body.split(/^##[ \t]+(?=\S)/m).slice(1).map((entry): PlanUpdate => {
    const [heading, ...lines] = entry.split(/\r?\n/)
    const says: PlanUpdate['says'] = []
    let fresh = true
    for (const line of lines.map((l) => l.trim())) {
      if (!line) { fresh = true; continue }
      const [, label, said] = /^(?:[-*]\s+)?\*\*([^*]+?):?\*\*:?\s*(.*)$/.exec(line) ?? []
      if (label) says.push({ label: label.trim(), text: said })
      else if (!fresh && says.length) says[says.length - 1].text += `${/^[-*\d]/.test(line) ? '\n' : ' '}${line}`
      else says.push({ label: null, text: line })
      fresh = false
    }
    const take = (name: string) => {
      const at = says.findIndex((s) => s.label && same(s.label, name))
      return at < 0 ? null : says.splice(at, 1)[0].text.trim() || null
    }
    const status = take('Status')
    return { date: isoDate(heading), heading: heading.trim(), status, going: readGoing(status), confirmedBy: take('Confirmed by'), says: says.filter((s) => s.text.trim()), body: bodyOf(lines) }
  })
  // They're written newest first, so two from the same day keep their order.
  return updates.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
}

/** Markdown as plain words, for places too small for formatting. */
export const plainText = (markdown: string): string =>
  markdown.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`]|\b_|_\b/g, '').replace(/\s+/g, ' ').trim()

/** An update in a sentence or two, for lists. */
export function summaryOf(update: PlanUpdate | null): string {
  const said = update?.says.find((s) => s.label && same(s.label, 'What changed')) ?? update?.says.find((s) => !s.label || !same(s.label, 'Next'))
  return plainText(said?.text ?? '')
}

const LINKED = /^drafts\/[^/]+\.md$/

function readLinkedDraft(path: string, source: string): LinkedDraft[] {
  const { properties: p } = readProperties(source)
  const branch = text(p.draft)
  return branch ? [{ path, branch, title: text(p.title) ?? branch, system: text(p.system), by: text(p.by), started: isoDate(p.started) }] : []
}

/** Fill in what a project's own files say. `docs` holds their text, by path inside the project. */
export function planProject(project: Project, docs: Record<string, string>, from: ReadFrom): PlannedProject {
  const inside = (name: string) => docs[Object.keys(docs).find((d) => d.toLowerCase() === name) ?? ''] ?? ''
  const main = docs[project.open.slice(project.path.length + 1)] ?? docs[''] ?? ''
  const { properties, body } = readProperties(main)
  // A readme can leave things to the pitch.
  const pitch = readProperties(inside('pitch.md')).properties
  const say = (...keys: string[]): unknown => keys.map((k) => properties[k] ?? pitch[k]).find((v) => text(v) || Array.isArray(v))
  const status = text(say('status')) ?? /(?:^|[·|])\s*(?:\*\*)?status:(?:\*\*)?[ \t]*([^·|*\n]+)/im.exec(body.slice(0, 1500))?.[1] ?? ''
  const owners = list(say('owners', 'owner'))
  const systems = list(say('systems', 'system'))
  const updates = readUpdates(inside('updates.md'))
  const breakthrough = text(say('breakthrough'))
  const id = readStatus(status) ?? (project.state === 'done' ? 'complete' : project.state === 'paused' ? 'paused' : project.state === 'planned' ? 'to-do' : project.approved ? 'in-progress' : 'to-shape')
  return {
    ...project,
    title: text(say('title')) ?? nameFrom(project, body),
    owners: owners.length ? owners : list(project.owner),
    systems: systems.length ? systems : null,
    links: readLinks(say('links')),
    from,
    phase: phaseOf(id),
    status: id,
    description: text(say('description')),
    setUp: !!(owners.length || project.owner || status || breakthrough || updates.length || !project.approved),
    breakthrough,
    stage: text(say('stage')),
    started: isoDate(say('started')),
    ends: isoDate(say('ends')),
    latest: updates[0] ?? null,
    tasks: readTasks(inside('tasks.md')),
    linkedDrafts: Object.keys(docs).filter((d) => LINKED.test(d)).flatMap((d) => readLinkedDraft(`${project.path}/${d}`, docs[d])),
    files: Object.keys(docs).filter((d) => !LINKED.test(d)).map((d) => d ? `${project.path}/${d}` : project.path).sort(),
  }
}

/** Which of a project's files the Planning pages read. */
export const planFiles = (project: { path: string; open: string }, file: string): boolean =>
  file === project.open || [/^(pitch|updates|tasks)\.md$/i, LINKED].some((kind) => kind.test(file.slice(project.path.length + 1)))

/** The breakthrough a document is, by its folder's name. */
export const breakthroughId = (path: string): string | null => /^work\/(?:[^/]+\/)?breakthroughs\/([^/._][^/]*)\/breakthrough\.md$/i.exec(path)?.[1] ?? null
export const breakthroughPath = (id: string): string => `work/breakthroughs/${id}/breakthrough.md`

export function readBreakthrough(path: string, source: string, from: ReadFrom): Breakthrough {
  const { properties: p, body } = readProperties(source)
  const status = (text(p.status) ?? '').toLowerCase()
  const systems = list(p.systems ?? p.system)
  const id = breakthroughId(path) ?? path
  const now = text(p.now), target = text(p.target), metric = text(p.metric)
  return {
    path, id, from,
    title: text(p.title) ?? titleOf(body) ?? id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()),
    owners: list(p.owners ?? p.owner),
    systems: systems.length ? systems : null,
    links: readLinks(p.links),
    phase: /^(done|complete|finished|stopped)/.test(status) ? 'completed' : /^(planned|proposed|later|not started|draft|idea)/.test(status) ? 'planned' : 'progress',
    paused: /^(paused|on hold)/.test(status),
    quarter: text(p.quarter),
    nextCheck: isoDate(p['next-check']),
    now, target, by: isoDate(p.by), measure: text(p.measure), metric,
    order: numberIn(text(p.order)),
    question: !now && !target && !metric,
    answer: text(p.answer),
  }
}

/** The first number in “72%” or “$1,200”. Null when there isn't one. */
export const numberIn = (value: string | null): number | null => {
  const found = /-?\d[\d,]*(?:\.\d+)?/.exec(value ?? '')?.[0]
  return found ? Number(found.replace(/,/g, '')) : null
}

/** How full its bar is and where the target sits, both from 0 to 100. Null when it isn't about a number. */
export function progressOf({ now, target, phase }: Pick<Breakthrough, 'now' | 'target' | 'phase'>): { at: number; goal: number } | null {
  const goal = numberIn(target)
  const at = numberIn(now)
  if (goal === null || goal <= 0) return null
  // Room past the target, so beating it shows. A percentage can't go past 100.
  const most = /%/.test(target!) ? 100 : Math.max(goal * 1.18, at ?? 0)
  const share = (n: number) => Math.round(Math.max(0, Math.min(1, n / most)) * 100)
  return { at: at === null ? phase === 'completed' ? 100 : 0 : share(at), goal: share(goal) }
}

/** Whether a project says it's part of this breakthrough, by its folder's name or its title. */
export const partOf = (project: Pick<PlannedProject, 'breakthrough'>, b: Pick<Breakthrough, 'id' | 'title'>): boolean =>
  !!project.breakthrough && (same(project.breakthrough, b.id) || same(project.breakthrough, b.title))

/** The first thing on a plan's checklist that isn't done. */
export const nextStep = (plan: string): string | null => /^\s*[-*]\s+\[ \]\s+(.+)$/m.exec(plan)?.[1].trim() ?? null
