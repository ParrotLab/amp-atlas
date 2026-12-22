import type { SystemConfig } from '../company/schema'
import type { Standards } from '../company/standards'
import { readProperties } from '../system/readSystem'
import type { ChangedFile, Check } from './submitCheck'

/** What the company says a playbook's or an agent's properties should be. */
export interface PropertyRules {
  subSystems: Pick<SystemConfig['subSystems'][number], 'id' | 'name' | 'alsoCalled'>[]
  /** The company's own starting points. Every property in one of them is expected in the files made from it. */
  standards: Standards
}

const PLAYBOOK = /^\.claude\/skills\/([^/_][^/]*)\/SKILL\.md$/
const AGENT = /^\.claude\/agents\/([^/]+)\.md$/
const USUAL = ['name', 'description', 'system', 'sub-system', 'run-mode', 'status', 'last-updated']
const FOR_AGENTS = ['name', 'description', 'run-mode']
/** Older files still use this name. */
const OLD_NAMES: Record<string, string> = { 'sub-system': 'sub-pillar' }

const slug = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const text = (value: unknown): string =>
  value instanceof Date ? value.toISOString().slice(0, 10) : typeof value === 'string' || typeof value === 'number' ? String(value).trim() : ''

function expected(id: string, standards: Standards): string[] {
  const own = standards[id.endsWith('-sop') ? 'sop' : 'playbook']
  // Filled-in values like {{name}} aren't valid YAML, so only the names are read.
  const head = own && /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---/.exec(own)?.[1]
  const keys = head ? [...head.matchAll(/^([A-Za-z][\w-]*):/gm)].map((m) => m[1]) : []
  return keys.length ? keys : USUAL
}

/** Whether the playbooks and agents in a draft say everything the company's standard asks for. */
export function checkProperties(files: ChangedFile[], read: (path: string) => string | null, { subSystems, standards }: PropertyRules): Check {
  const check: Check = { about: 'Properties follow the company’s standard', problems: [] }
  const known = new Set(subSystems.flatMap((s) => [s.id, s.name, ...s.alsoCalled].map(slug)))
  for (const { path, change } of files) {
    const playbook = PLAYBOOK.exec(path)?.[1]
    const id = playbook ?? AGENT.exec(path)?.[1]
    if (change === 'removed' || !id) continue
    const source = read(path)
    if (source === null) continue
    const { properties: p } = readProperties(source)
    const value = (key: string): string => text(p[key]) || text(p[OLD_NAMES[key]])
    const wanted = (playbook ? expected(id, standards) : FOR_AGENTS).filter((key) => key !== 'sub-system' || known.size > 0)

    const problems: string[] = []
    const missing = wanted.filter((key) => !value(key) && !(Array.isArray(p[key]) && (p[key] as unknown[]).length))
    if (missing.length) problems.push(`Still needs ${missing.join(', ')}.`)
    if (value('name') && value('name') !== id) problems.push(`Its name should be “${id}”, the same as its ${playbook ? 'folder' : 'file'}.`)
    if (value('run-mode') && !/^(interactive|autonomous)\b/i.test(value('run-mode'))) problems.push('Its run mode should be interactive or autonomous.')
    if (playbook && known.size && value('sub-system') && !known.has(slug(value('sub-system')))) problems.push(`There’s no sub-system called “${value('sub-system')}”.`)
    if (value('last-updated') && !/^\d{4}-\d{2}-\d{2}/.test(value('last-updated'))) problems.push('Its last-updated date should look like 2026-01-31.')
    if (problems.length) check.problems.push({ file: path, message: problems.join(' ') })
  }
  return check
}
