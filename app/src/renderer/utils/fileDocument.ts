import yaml from 'js-yaml'
import { readProperties } from '../../shared/system/readSystem'
import { keepOriginal } from './keepOriginal'

export interface FileDocument {
  data: Record<string, unknown>
  body: string
  /** The frontmatter as written in the file, with its fences. Kept so saving doesn't reformat it. */
  head?: string
  /** What's wrong with the frontmatter. `data` then holds what could be read, and the text is saved as is. */
  problem?: string
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/**
 * Split a markdown file into its YAML frontmatter (`data`) and `body`.
 * Uses js-yaml directly so it runs in the browser/renderer (no Node Buffer).
 */
export function parseDocument(raw: string): FileDocument {
  const match = raw.match(FRONTMATTER_RE)
  if (!match) return { data: {}, body: raw }
  const rest = { body: raw.slice(match[0].length), head: match[0] }
  try {
    const loaded = yaml.load(match[1], { schema })
    if (loaded === undefined || loaded === null) return { data: {}, ...rest }
    if (typeof loaded === 'object' && !Array.isArray(loaded)) return { data: loaded as Record<string, unknown>, ...rest }
    // Two lines that happen to look like the edges of properties, with ordinary text between them.
    return { data: {}, body: raw }
  } catch (error) {
    return { data: readProperties(match[0]).properties, ...rest, problem: explain(error, match[1]) }
  }
}

/** What to fix, for someone who has never heard of YAML. */
function explain(error: unknown, text: string): string {
  const line = error instanceof yaml.YAMLException ? error.mark?.line : undefined
  if (line === undefined) return 'Something here isn’t written correctly.'
  const [, key, value] = /^([\w-]+):\s+([^"'|>].*)$/.exec(text.split(/\r?\n/)[line] ?? '') ?? []
  return value?.includes(': ')
    ? `Line ${line + 1}: “${key}” has a colon in its text. Put quotes around the whole text.`
    : `Line ${line + 1} isn’t written correctly.`
}

// Dates stay as they're written instead of becoming a moment in time.
const schema = yaml.CORE_SCHEMA
const toYaml = (data: Record<string, unknown>) => yaml.dump(data, { lineWidth: -1, schema })
const sameData = (a: unknown, b: unknown) => toYaml(a as Record<string, unknown>) === toYaml(b as Record<string, unknown>)

/**
 * The original frontmatter with only the changed properties rewritten, so comments, quotes and line
 * breaks stay as they were. Null when that can't be done safely.
 */
function keepHead(head: string, data: Record<string, unknown>): string | null {
  const { data: before, problem } = parseDocument(head)
  if (problem || sameData(before, data)) return head
  const written = head.match(FRONTMATTER_RE)![1]
  const next = head.replace(written, () => keepOriginal(written, toYaml(before), toYaml(data)).trimEnd())
  return sameData(parseDocument(next).data, data) ? next : null
}

/**
 * Recombine frontmatter + body. Empty data => no frontmatter fence. Unknown keys are preserved.
 * Pass the file's original `head` to keep how its frontmatter was written.
 */
export function composeDocument(data: Record<string, unknown>, body: string, head?: string): string {
  const kept = head ? keepHead(head, data) : null
  if (!kept && !Object.keys(data).length) return body.endsWith('\n') ? body : body + '\n'
  if (kept) return (kept.endsWith('\n') ? kept : kept + '\n') + (body.endsWith('\n') ? body : body + '\n')
  const yamlStr = toYaml(data).replace(/\n$/, '')
  const sep = body.startsWith('\n') ? '' : '\n'
  let out = `---\n${yamlStr}\n---\n${sep}${body}`
  if (!out.endsWith('\n')) out += '\n'
  return out
}

/** The properties as text to edit, without the lines around them. */
export function propertiesText(data: Record<string, unknown>, head?: string): string {
  return FRONTMATTER_RE.exec(composeDocument(data, '', head))?.[1] ?? ''
}

/** Read properties someone typed as text. The problem says why they can't be used yet. */
export function readPropertiesText(text: string): { data: Record<string, unknown>; head?: string } | { problem: string } {
  if (!text.trim()) return { data: {} }
  const head = `---\n${text.replace(/\s+$/, '')}\n---\n`
  const doc = parseDocument(head)
  if (doc.problem) return { problem: doc.problem }
  if (doc.head !== head || (!Object.keys(doc.data).length && !/^\s*#/.test(text))) return { problem: 'Each line needs a name, a colon and a value, like “owner: Casey”.' }
  return { data: doc.data, head }
}
