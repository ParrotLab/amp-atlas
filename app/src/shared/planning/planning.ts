import { readProperties } from '../system/readSystem'
import type { Project } from '../work/work'

/** How a project is going, from its latest update. */
export type Going = 'on-track' | 'at-risk' | 'stuck'
export const GOING: Record<Going, string> = { 'on-track': 'On track', 'at-risk': 'At risk', stuck: 'Stuck' }

/** Which of the lists on the Planning page something is in. */
export type Phase = 'progress' | 'planned' | 'completed'

/** What a breakthrough or project can say its status is. */
export const STATUS: Record<Phase | 'paused' | 'stopped', string> = {
  progress: 'In progress', planned: 'Proposed', completed: 'Done', paused: 'Paused', stopped: 'Done, stopped early',
}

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
  stopped: boolean
  /** Someone wrote down who owns it, how it's going or what it's for. Many older folders say nothing. */
  setUp: boolean
  breakthrough: string | null
  stage: string | null
  started: string | null
  ends: string | null
  latest: PlanUpdate | null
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
}

export interface Plans { projects: PlannedProject[]; breakthroughs: Breakthrough[] }

/** Everything the Planning pages need from one system. `mine` is how this person's own drafts have it, the newest draft first. */
export interface SystemPlanning extends Plans { mine: Plans }

const text = (value: unknown): string | null =>
  (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '') || null
/** Lists are written both as “a, b” and as a list. */
const list = (value: unknown): string[] =>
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
    return { date: isoDate(heading), heading: heading.trim(), status, going: readGoing(status), confirmedBy: take('Confirmed by'), says: says.filter((s) => s.text.trim()) }
  })
  // They're written newest first, so two from the same day keep their order.
  return updates.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
}

/** An update in a sentence or two, for lists. */
export const summaryOf = (update: PlanUpdate | null): string =>
  update?.says.filter((s) => !s.label || !same(s.label, 'Next')).map((s) => s.text).join(' ').replace(/\s+/g, ' ').trim() ?? ''

export interface NewUpdate {
  date: string
  status: string
  /** Lines in the order they're written, such as Decision, Why and Next. Empty ones are left out. */
  says: { label: string; text: string }[]
  by: string
}

/** Put a new entry above the others. */
export function addUpdate(source: string, name: string, update: NewUpdate): string {
  const line = (label: string, said: string) => `**${label}:** ${said.trim().replace(/\s*\r?\n\s*/g, ' ')}`
  const entry = [`## ${update.date}`, '', line('Status', update.status), ...update.says.filter((s) => s.text.trim()).map((s) => line(s.label, s.text)), line('Confirmed by', update.by), ''].join('\n')
  if (!source.trim()) return `# Updates: ${name}\n\n${entry}`
  const first = /^##[ \t]+\S/m.exec(source)
  if (!first) return `${source.trimEnd()}\n\n${entry}`
  return `${source.slice(0, first.index)}${entry}\n${source.slice(first.index)}`
}

/** Say that the newest entry is right. Null when it can't be found, or someone already did. */
export function confirmUpdate(source: string, by: string): string | null {
  const latest = readUpdates(source)[0]
  if (!latest || latest.confirmedBy) return null
  const start = source.indexOf(`## ${latest.heading}`)
  if (start < 0) return null
  const next = /\n##[ \t]+\S/.exec(source.slice(start + 3))
  const end = next ? start + 3 + next.index : source.length
  return `${source.slice(0, end).trimEnd()}\n**Confirmed by:** ${by}\n${next ? `\n${source.slice(end).replace(/^\n+/, '')}` : ''}`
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
  return {
    ...project,
    title: text(say('title')) ?? nameFrom(project, body),
    owners: owners.length ? owners : list(project.owner),
    systems: systems.length ? systems : null,
    links: readLinks(say('links')),
    from,
    phase: project.state === 'done' ? 'completed' : project.state === 'planned' || !project.approved ? 'planned' : 'progress',
    stopped: /\bstopped|cancell?ed\b/i.test(status),
    setUp: !!(owners.length || project.owner || status || breakthrough || updates.length || !project.approved),
    breakthrough,
    stage: text(say('stage')),
    started: isoDate(say('started')),
    ends: isoDate(say('ends')),
    latest: updates[0] ?? null,
    linkedDrafts: Object.keys(docs).filter((d) => LINKED.test(d)).flatMap((d) => readLinkedDraft(`${project.path}/${d}`, docs[d])),
    files: Object.keys(docs).filter((d) => !LINKED.test(d)).map((d) => d ? `${project.path}/${d}` : project.path).sort(),
  }
}

/** Which of a project's files the Planning pages read. */
export const planFiles = (project: { path: string; open: string }, file: string): boolean =>
  file === project.open || [/^(pitch|updates)\.md$/i, LINKED].some((kind) => kind.test(file.slice(project.path.length + 1)))

/** The breakthrough a document is, by its folder's name. */
export const breakthroughId = (path: string): string | null => /^work\/(?:[^/]+\/)?breakthroughs\/([^/._][^/]*)\/breakthrough\.md$/i.exec(path)?.[1] ?? null
export const breakthroughPath = (id: string): string => `work/breakthroughs/${id}/breakthrough.md`

export function readBreakthrough(path: string, source: string, from: ReadFrom): Breakthrough {
  const { properties: p, body } = readProperties(source)
  const status = (text(p.status) ?? '').toLowerCase()
  const systems = list(p.systems ?? p.system)
  const id = breakthroughId(path) ?? path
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
    now: text(p.now), target: text(p.target), by: isoDate(p.by), measure: text(p.measure),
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
