import { isCollection, isNode, isPair, LineCounter, parseDocument, type Document } from 'yaml'
import type { z } from 'zod'
import { camel, FORMAT_VERSION, type Camel } from './schema'

/** Something in a settings file that needs fixing. The message is shown to people as is. */
export interface Problem {
  file: string
  line: number | null
  message: string
  /** An error stops the new settings from being used. A warning doesn't. */
  level: 'error' | 'warning'
}

type Path = readonly PropertyKey[]
export type Locate = (path: Path) => number | null

export interface FileResult<T> {
  value: T | null
  problems: Problem[]
  /** The line a setting is on, for checks that compare files. */
  locate: Locate
}

const list = (items: readonly unknown[]): string => {
  const words = items.map((i) => `“${String(i)}”`)
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} or ${words[words.length - 1]}`
}

const KINDS: Record<string, string> = {
  string: 'text', number: 'a number', int: 'a whole number', boolean: '“true” or “false”', array: 'a list', object: 'a group of settings',
}

/** How different two words are, counting letters added, removed or swapped for another. */
function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    }
    row = next
  }
  return row[b.length]
}

export function closest(word: string, options: Iterable<string>): string | null {
  let best: string | null = null
  let least = Math.max(1, Math.floor(word.length / 3)) + 1
  for (const option of options) {
    const d = distance(word.toLowerCase(), option.toLowerCase())
    if (d < least) { best = option; least = d }
  }
  return best
}

function lineFinder(doc: Document, lines: LineCounter): Locate {
  return (path) => {
    let node: unknown = doc.contents
    let offset = isNode(node) ? node.range?.[0] : undefined
    for (const key of path) {
      if (!isCollection(node)) break
      const item: unknown = typeof key === 'number'
        ? node.items[key]
        : node.items.find((i) => isPair(i) && isNode(i.key) && String(i.key) === key)
      if (!item) break // A missing setting is reported where it should have been.
      const at = isPair(item) ? item.key : item
      if (isNode(at) && at.range) offset = at.range[0]
      node = isPair(item) ? item.value : item
    }
    return offset === undefined ? null : lines.linePos(offset).line
  }
}

const valueAt = (data: unknown, path: Path): unknown =>
  path.reduce<unknown>((value, key) => (value as Record<PropertyKey, unknown> | null | undefined)?.[key], data)

/** The setting's own name, or the list it belongs to when the problem is one item in a list. */
const settingName = (path: Path): string => String([...path].reverse().find((k) => typeof k === 'string') ?? 'this file')

function explain(issue: z.core.$ZodIssue, data: unknown): string {
  const name = settingName(issue.path)
  const found = valueAt(data, issue.path)
  if (found === undefined) return `“${name}” is missing.`
  if (found === null) return `“${name}” is empty.`
  const says = typeof found === 'object' ? '' : ` It says “${String(found)}”.`
  if (issue.code === 'invalid_type') return `“${name}” should be ${KINDS[issue.expected] ?? issue.expected}.${says}`
  if (issue.code === 'invalid_value') return `“${name}” should be ${list(issue.values)}.${says}`
  return `“${name}” ${issue.message}.${says}`
}

/** Read one settings file. Settings Atlas doesn't know are reported and left out, so a typo is never silent. */
export function readFile<S extends z.ZodType>(file: string, source: string, schema: S): FileResult<Camel<z.output<S>>> {
  const lines = new LineCounter()
  const doc = parseDocument(source, { lineCounter: lines, prettyErrors: false })
  const locate = lineFinder(doc, lines)
  const problems: Problem[] = []
  const report = (level: Problem['level'], line: number | null, message: string): void => { problems.push({ file, line, message, level }) }
  const failed = { value: null, problems, locate }

  if (doc.errors.length) {
    const [error] = doc.errors
    report('error', lines.linePos(error.pos[0]).line, error.code === 'DUPLICATE_KEY'
      ? 'The same setting is here twice. Keep one.'
      : 'Atlas can’t read this line. Check the spacing, and put quotes around text that has a colon in it.')
    return failed
  }

  let data: unknown
  try { data = doc.toJS() } catch { report('error', null, 'Atlas can’t read this file.'); return failed }
  if (data === null || typeof data !== 'object' || Array.isArray(data)) {
    report('error', 1, data === null ? 'This file is empty.' : 'This file should be a list of settings, like “name: Orders”.')
    return failed
  }

  // Checked first: a newer format would otherwise show up as a page of confusing errors.
  const version = (data as Record<string, unknown>).version
  if (typeof version === 'number' && version > FORMAT_VERSION) {
    report('error', locate(['version']), 'This file needs a newer version of Atlas. Update Atlas to use it.')
    return failed
  }

  let result = schema.safeParse(data)
  if (!result.success) {
    for (const issue of result.error.issues) {
      if (issue.code !== 'unrecognized_keys') continue
      const group = valueAt(data, issue.path) as Record<string, unknown>
      const known = knownKeys(schema, issue.path)
      for (const key of issue.keys) {
        const guess = closest(key, known.filter((k) => !(k in group)))
        report('warning', locate([...issue.path, key]), `Atlas doesn’t know the setting “${key}”, so it’s ignored.${guess ? ` Did you mean “${guess}”?` : ''}`)
        delete group[key]
      }
    }
    result = schema.safeParse(data)
  }
  if (!result.success) {
    for (const issue of result.error.issues) report('error', locate(issue.path), explain(issue, data))
    return failed
  }
  return { value: camel(result.data), problems, locate }
}

/** The settings allowed at one place in a file. */
function knownKeys(schema: z.ZodType, path: Path): string[] {
  let at: unknown = schema
  const unwrap = (s: unknown): unknown => {
    const def = (s as { def?: { innerType?: unknown } } | undefined)?.def
    return def?.innerType ? unwrap(def.innerType) : s
  }
  for (const key of path) {
    const inner = unwrap(at) as { shape?: Record<PropertyKey, unknown>; element?: unknown } | undefined
    at = typeof key === 'number' ? inner?.element : inner?.shape?.[key]
  }
  return Object.keys((unwrap(at) as { shape?: object } | undefined)?.shape ?? {})
}
