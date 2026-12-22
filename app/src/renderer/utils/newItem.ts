import yaml from 'js-yaml'
import playbook from '../../../templates/company/config/standards/playbook.md?raw'
import projectBraindump from '../../../templates/company/config/standards/project-braindump.md?raw'
import projectPitch from '../../../templates/company/config/standards/project-pitch.md?raw'
import sop from '../../../templates/company/config/standards/sop.md?raw'
import type { Standard, Standards } from '../../shared/company/standards'
import type { RunMode } from '../../shared/system/readSystem'
import { slugify, type ScaffoldFile } from './scaffold'

export type NewItemKind = 'playbook' | 'sop' | 'project'

/** What the person filled in. */
export interface NewItem {
  kind: NewItemKind
  name: string
  /** The sub-system's id, or '' for none. */
  subSystem: string
  runMode: RunMode
  purpose: string
}

/** What the files say besides that. */
export interface NewItemFacts {
  system: string
  /** Today and who's adding it, as in 2026-10-28 (Casey). */
  updated: string
  standards: Standards
}

/** Used for anything the company hasn't written its own version of. */
const BUILT_IN: Record<Standard, string> = {
  playbook, sop, 'project-pitch': projectPitch, 'project-braindump': projectBraindump,
}

/** The name as it's used in file names. “Flag stale follow-ups (playbook)” and “Flag stale follow-ups” are the same. */
const idPart = (name: string): string => slugify(name).replace(/-(playbook|sop)$/, '')

/** Where the new item goes, or null until it has a usable name. The first file is the one to open. */
export function placeFor({ kind, name, subSystem }: Pick<NewItem, 'kind' | 'name' | 'subSystem'>): { id: string; folder: string; files: string[] } | null {
  const part = idPart(name)
  if (!part) return null
  if (kind === 'project') {
    const folder = ['work', subSystem, 'projects', part].filter(Boolean).join('/')
    return { id: part, folder, files: [`${folder}/pitch.md`, `${folder}/braindump.md`] }
  }
  const id = `${subSystem ? `${subSystem}__` : ''}${part}-${kind}`
  const folder = `.claude/skills/${id}`
  return { id, folder, files: [`${folder}/SKILL.md`] }
}

/** “Flag stale follow-ups” becomes “Add flag stale follow-ups”. Names like “EOD check” keep their capitals. */
export function draftNameFor(name: string): string {
  const words = name.trim()
  return `Add ${/^[A-Z][^A-Z]*(\s|$)/.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words}`
}

/** A property's value, in quotes when it would otherwise be read as something else. */
function asProperty(value: string): string {
  try {
    if ((yaml.load(`value: ${value}`, { schema: yaml.CORE_SCHEMA }) as { value?: unknown })?.value === value) return value
  } catch { /* needs quotes */ }
  return value ? JSON.stringify(value) : ''
}

const fill = (template: string, value: (key: string) => string | undefined): string =>
  template.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (whole, key: string) => value(key) ?? whole)

function render(template: string, values: Record<string, string>): string {
  const [head = ''] = /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/.exec(template) ?? []
  const read = (key: string) => Object.hasOwn(values, key) ? values[key] : undefined
  const properties = fill(head, key => {
    const value = read(key)
    return value === undefined ? undefined : asProperty(value.replace(/\s+/g, ' ').trim())
  })
  const body = fill(template.slice(head.length), key => key === 'purpose' && !values.purpose ? '[What this is for, in a sentence or two]' : read(key))
  return properties.replace(/[ \t]+$/gm, '') + body
}

/** The new item's files, filled in from the company's standards. The first one is the one to open. */
export function filesFor(item: NewItem, facts: NewItemFacts): ScaffoldFile[] {
  const place = placeFor(item)
  if (!place) return []
  const values = {
    id: place.id,
    name: item.name.trim(),
    purpose: item.purpose.trim(),
    system: facts.system,
    'sub-system': item.subSystem,
    'run-mode': item.kind === 'sop' ? 'interactive' : item.runMode,
    updated: facts.updated,
    date: facts.updated.slice(0, 10),
  }
  const standards: Standard[] = item.kind === 'project' ? ['project-pitch', 'project-braindump'] : [item.kind]
  return standards.map((standard, i) => ({
    path: place.files[i],
    content: render(facts.standards[standard] ?? BUILT_IN[standard], values),
  }))
}

/**
 * Add a playbook to the ones an agent runs, changing nothing else in its file. Returns null when
 * the file's list is written in a way Atlas can't safely add to.
 */
export function addToAgent(source: string, playbookId: string): string | null {
  const head = /^\uFEFF?---[ \t]*\r?\n[\s\S]*?\r?\n---[ \t]*(?=\r?\n|$)/.exec(source)?.[0]
  if (!head) return null
  const eol = head.includes('\r\n') ? '\r\n' : '\n'
  const lines = head.split(/\r?\n/)
  const at = lines.findIndex(line => /^skills:/.test(line))
  if (at < 0) lines.splice(-1, 0, 'skills:', `  - ${playbookId}`)
  else {
    const value = lines[at].slice('skills:'.length).trim()
    if (value === '' || value === '[]') {
      let last = at
      while (/^\s*-\s/.test(lines[last + 1])) last++
      if (last > at && lines.slice(at + 1, last + 1).some(line => line.replace(/^\s*-\s+/, '').trim() === playbookId)) return source
      lines[at] = 'skills:'
      const indent = last > at ? /^\s*/.exec(lines[last])![0] : '  '
      lines.splice(last + 1, 0, `${indent}- ${playbookId}`)
    } else if (/^\[[^\]#]*\]$/.test(value)) lines[at] = `skills: ${value.slice(0, -1).trimEnd()}, ${playbookId}]`
    else if (/^[\w\s,-]+$/.test(value)) lines[at] = `skills: ${value.replace(/[,\s]+$/, '')}, ${playbookId}`
    else return null
  }
  return lines.join(eol) + source.slice(head.length)
}

/** What Claude is asked when the person wants help writing it. */
export function askClaudeFor(item: NewItem, path: string): string {
  const what = { playbook: 'playbook', sop: 'SOP, which a person follows step by step', project: 'project pitch' }[item.kind]
  return [
    `Help me write a new ${what}: ${path}`,
    `What it's for: ${item.purpose.trim()}`,
    'Keep the headings that are there and fill in each part in plain language. Look at similar ones in this system first, and ask me about anything you’re not sure of. Don’t change any other files.',
  ].join('\n\n')
}
