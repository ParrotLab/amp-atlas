import { readProperties } from '../system/readSystem'
import { isoDate, list, readStatus, STATUS, type StatusId } from './planning'

/** One task in a project's tasks.md. */
export interface PlanTask {
  title: string
  status: StatusId
  /** Names or GitHub usernames, as they're written. */
  owners: string[]
  /** ISO dates. */
  start: string | null
  due: string | null
  /** Markdown. */
  description: string
}

const LABEL = /^(?:[-*]\s+)?\*\*(status|owners?|start|started|due|ends)(?::\*\*|\*\*:)[ \t]*(.*)$/i

/** The file as the part above the first task, and each task as it's written. */
function split(source: string): { top: string; entries: string[] } {
  const parts: string[] = ['']
  let fenced = false
  for (const line of source.split(/(?<=\n)/)) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced
    if (!fenced && /^##[ \t]+\S/.test(line)) parts.push(line)
    else parts[parts.length - 1] += line
  }
  return { top: parts[0], entries: parts.slice(1) }
}

function readTask(entry: string): PlanTask {
  const [heading, ...lines] = entry.split(/\r?\n/)
  const said = new Map<string, string>()
  const rest: string[] = []
  for (const line of lines) {
    const [, label, value] = LABEL.exec(line.trim()) ?? []
    // Only the lines above the description are about the task itself.
    if (label && !rest.some((l) => l.trim())) said.set(label.toLowerCase(), value.trim())
    else rest.push(line)
  }
  return {
    title: heading.replace(/^##\s+/, '').trim(),
    status: readStatus(said.get('status')) ?? 'to-do',
    owners: list(said.get('owner') ?? said.get('owners')),
    start: isoDate(said.get('start') ?? said.get('started')),
    due: isoDate(said.get('due') ?? said.get('ends')),
    description: rest.join('\n').trim(),
  }
}

/** A project's tasks, in the order they're written. */
export const readTasks = (source: string): PlanTask[] => split(readProperties(source).body).entries.map(readTask)

/** A task the way tasks.md has it. A heading in the description gets smaller, so it can't start another task. */
export function writeTask(task: PlanTask): string {
  const lines = [
    ['Status', STATUS[task.status]], ['Owner', task.owners.join(', ')], ['Start', task.start], ['Due', task.due],
  ].flatMap(([label, value]) => value ? [`**${label}:** ${value}`] : [])
  const description = task.description.trim().replace(/^#{1,2}(?=[ \t])/gm, '###')
  return `## ${task.title.replace(/\s+/g, ' ').trim()}\n\n${lines.join('\n')}\n${description ? `\n${description}\n` : ''}`
}

export const newTasks = (title: string): string => `# Tasks: ${title}\n`

const join = (top: string, entries: string[]): string => `${[top.trimEnd(), ...entries.map((e) => e.trim())].filter(Boolean).join('\n\n')}\n`

/**
 * The file with one task changed, added or taken out, and every other task as it was written. The task is found by
 * what it said when it was read, because someone may have moved it since. Null when it isn't there any more.
 */
export function changeTask(source: string, before: PlanTask | null, after: PlanTask | null): string | null {
  const { top, entries } = split(source)
  if (!before) return after ? join(top, [...entries, writeTask(after)]) : source
  const was = JSON.stringify(before)
  const at = entries.findIndex((e) => JSON.stringify(readTask(e)) === was)
  if (at < 0) return null
  return join(top, after ? entries.with(at, writeTask(after)) : entries.toSpliced(at, 1))
}

/** A task nobody finished by the day it was due. */
export const isLate = (task: PlanTask, today: string): boolean => task.status !== 'complete' && !!task.due && task.due < today

/** What tells tasks apart in a link: the title, with a number when an earlier task has the same one. */
export function taskKeys(tasks: PlanTask[]): string[] {
  const seen = new Map<string, number>()
  return tasks.map(({ title }) => {
    const n = (seen.get(title) ?? 0) + 1
    seen.set(title, n)
    return n > 1 ? `${title} (${n})` : title
  })
}

/** Open tasks first, then the complete ones, each in the order they're written. */
export const openFirst = (tasks: PlanTask[]): PlanTask[] => [...tasks.filter((t) => t.status !== 'complete'), ...tasks.filter((t) => t.status === 'complete')]

const NOTES = /^###[ \t]+Notes[ \t]*$/im

/** A task's description as what it's about, and the notes people added under “### Notes”. `join` puts new details back with them. */
export function splitNotes(description: string): { details: string; notes: string; join: (details: string) => string } {
  const at = description.search(NOTES)
  const details = (at < 0 ? description : description.slice(0, at)).trim()
  const notes = at < 0 ? '' : description.slice(at).replace(NOTES, '').trim()
  return { details, notes, join: (next) => [next.trim(), notes && `### Notes\n\n${notes}`].filter(Boolean).join('\n\n') }
}

/** The task with one more note, under the others. Lines after the first are set in, so they stay part of it. */
export function addNote(task: PlanTask, { date, by, text }: { date: string; by: string; text: string }): PlanTask {
  const { details, notes } = splitNotes(task.description)
  const note = `- **${[date, by].filter(Boolean).join(', ')}:** ${text.trim().replace(/\r?\n/g, '\n  ')}`
  return { ...task, description: [details, `### Notes\n\n${notes ? `${notes}\n` : ''}${note}`].filter(Boolean).join('\n\n') }
}
