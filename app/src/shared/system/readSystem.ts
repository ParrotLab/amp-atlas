import { parse } from 'yaml'
import type { Files } from '../company/readCompany'
import type { SystemConfig } from '../company/schema'
import { readUpdated } from './updated'

export type RunMode = 'interactive' | 'autonomous'
export type Grade = 'A' | 'B' | 'C' | 'F'
export type Stage = 'draft' | 'live' | 'future'

export interface Playbook {
  /** Its folder's name, which is also how agents refer to it. */
  id: string
  /** Its name for people, such as “Grade the standard”. */
  name: string
  /** A playbook is run by an agent or with one. An SOP is followed by a person. */
  kind: 'playbook' | 'sop'
  path: string
  description: string
  /** The sub-system's id, or null when the file doesn't say. */
  subSystem: string | null
  runMode: RunMode | null
  stage: Stage
  /** Null until someone grades it. */
  grade: Grade | null
  owner: string | null
  updated: { date: string; by: string | null } | null
}

export interface Agent {
  id: string
  /** Its name for people, such as “Desk agent”. */
  name: string
  path: string
  description: string
  /** Ids of the playbooks it runs. They may not all exist. */
  playbooks: string[]
  runMode: RunMode | null
  /** What it can use, as its file lists it. Empty when the file doesn't say. */
  tools: string[]
  model: string | null
}

export interface SubSystem {
  id: string
  name: string
  manager: string | null
  readme: string | null
}

export interface System {
  subSystems: SubSystem[]
  playbooks: Playbook[]
  agents: Agent[]
  /** Files whose properties aren't written correctly. Atlas still reads what it can. */
  needsFixing: string[]
}

type Properties = Record<string, unknown>

const PLAYBOOK = /^\.claude\/skills\/([^/_][^/]*)\/SKILL\.md$/
const AGENT = /^\.claude\/agents\/([^/]+)\.md$/
const README = /^readmes\/([^/]+)\.md$/i

/** The files `readSystem` uses, so callers don't have to read a whole repo. */
export const usedForSystem = (path: string): boolean => [PLAYBOOK, AGENT, README].some((p) => p.test(path))

/**
 * A file's properties. Many real files have a colon in an unquoted description, which isn't valid
 * YAML, so those are read one line at a time instead of being skipped.
 */
export function readProperties(source: string): { properties: Properties; body: string; valid: boolean } {
  const match = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(source)
  if (!match) return { properties: {}, body: source, valid: !/^\uFEFF?---[ \t]*\r?\n/.test(source) }
  const body = source.slice(match[0].length)
  try {
    const data: unknown = parse(match[1], { prettyErrors: false, logLevel: 'error' })
    if (data === null) return { properties: {}, body, valid: true }
    if (typeof data === 'object' && !Array.isArray(data)) return { properties: data as Properties, body, valid: true }
  } catch { /* read below */ }

  const properties: Properties = {}
  let list: string[] | null = null
  for (const line of match[1].split(/\r?\n/)) {
    const item = /^\s*-\s+(.*)$/.exec(line)
    if (item && list) { list.push(unquote(item[1])); continue }
    const property = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line)
    if (!property) continue
    const [, key, value] = property
    if (value) { properties[key] = unquote(value); list = null }
    else properties[key] = list = []
  }
  return { properties, body, valid: false }
}

const unquote = (value: string): string => value.trim().replace(/^(["'])(.*)\1$/, '$2')
const text = (value: unknown): string => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''
const slug = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Names and lists are written both as `a, b` and as a YAML list. */
const names = (value: unknown): string[] =>
  (Array.isArray(value) ? value.map(text) : text(value).split(',')).map((n) => n.trim()).filter(Boolean)

/** The first word decides, because some files explain themselves after it. */
function readRunMode(value: unknown): RunMode | null {
  const word = /^\w+/.exec(text(value).toLowerCase())?.[0]
  return word === 'interactive' || word === 'autonomous' ? word : null
}

/** One “status” property has been used for a playbook's grade and for how finished it is. */
function readStatus(value: unknown): { stage: Stage; grade: Grade | null } {
  const status = text(value)
  const grade = /^(?:reviewed\s*[-–—:]\s*)?([ABCF])(?:\s*\(.*\))?$/i.exec(status)?.[1].toUpperCase() as Grade | undefined
  const word = /^\w+/.exec(status.toLowerCase())?.[0]
  return { grade: grade ?? null, stage: word === 'draft' || word === 'future' ? word : 'live' }
}

type Spellings = Map<string, string>

const nameWords = (id: string): string[] =>
  id.replace(/^.*?__/, '').replace(/-(playbook|sop)$/, '').split(/[^a-zA-Z0-9]+/).filter(Boolean)

/** Learn words a file always writes one special way, like “EOD” or “LinkedIn”. */
function learnSpellings(id: string, source: string, spellings: Spellings): void {
  for (const word of nameWords(id)) {
    const found = new Set(source.match(new RegExp(`(?<![\\w/.-])${word}(?![\\w/-])`, 'gi')))
    const [only] = found
    if (found.size === 1 && /[A-Z]/.test(only.slice(1))) spellings.set(word, only)
  }
}

/** “desk__take-order-playbook” becomes “Take order”. */
function friendlyName(id: string, spellings: Spellings): string {
  const name = nameWords(id).map((word) => spellings.get(word) ?? word).join(' ')
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/**
 * Read a system from its repo's files. Older names and styles come out as the standard ones, so
 * the rest of Atlas only ever sees one way of writing things.
 */
export function readSystem(files: Files, config?: Pick<SystemConfig, 'subSystems'>): System {
  const known = config?.subSystems ?? []
  const standard = new Map(known.flatMap((s) => [s.id, s.name, ...s.alsoCalled].map((name) => [slug(name), s.id])))
  const needsFixing: string[] = []
  const spellings: Spellings = new Map()
  const playbooks: Playbook[] = []
  const agents: Agent[] = []
  const readmes = new Map<string, { path: string; manager: string | null }>()

  for (const path of Object.keys(files).sort()) {
    const readme = README.exec(path)
    if (readme) {
      const manager = /^\*\*(?:Manager|Owner):\*\*[ \t]*(.+)$/m.exec(files[path])?.[1].trim() ?? null
      const id = slug(readme[1])
      readmes.set(standard.get(id) ?? id, { path, manager })
      continue
    }
    const playbook = PLAYBOOK.exec(path)
    const agent = AGENT.exec(path)
    if (!playbook && !agent) continue

    const { properties: p, valid } = readProperties(files[path])
    if (!valid) needsFixing.push(path)
    const id = (playbook ?? agent)![1]
    const shared = { id, path, description: text(p.description), runMode: readRunMode(p['run-mode']) }
    if (agent) {
      learnSpellings(id, files[path], spellings)
      agents.push({ ...shared, name: id, playbooks: names(p.skills), tools: names(p.tools), model: text(p.model) || null })
      continue
    }
    learnSpellings(id, files[path], spellings)
    const group = slug(text(p['sub-system']) || text(p['sub-pillar']) || (/^(.+?)__/.exec(id)?.[1] ?? ''))
    playbooks.push({
      ...shared,
      ...readStatus(p.status),
      name: id, // Replaced below, once every file's spellings are known.
      kind: id.endsWith('-sop') ? 'sop' : 'playbook',
      subSystem: group ? standard.get(group) ?? group : null,
      owner: text(p.owner) || null,
      updated: readUpdated(p['last-updated']),
    })
  }

  for (const item of [...playbooks, ...agents]) item.name = friendlyName(item.id, spellings)

  const ids = new Set([...known.map((s) => s.id), ...playbooks.flatMap((p) => p.subSystem ?? [])])
  const subSystems = [...ids].map((id): SubSystem => {
    const set = known.find((s) => s.id === id)
    const readme = readmes.get(id)
    return { id, name: set?.name ?? friendlyName(id, spellings), manager: set?.manager ?? readme?.manager ?? null, readme: readme?.path ?? null }
  })
  return { subSystems, playbooks, agents, needsFixing }
}
