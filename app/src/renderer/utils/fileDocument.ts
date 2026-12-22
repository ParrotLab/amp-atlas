import yaml from 'js-yaml'
import { keepOriginal } from './keepOriginal'

export interface FileDocument {
  data: Record<string, unknown>
  body: string
  /** The frontmatter as written in the file, with its fences. Kept so saving doesn't reformat it. */
  head?: string
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/

/**
 * Split a markdown file into its YAML frontmatter (`data`) and `body`.
 * Uses js-yaml directly so it runs in the browser/renderer (no Node Buffer).
 */
export function parseDocument(raw: string): FileDocument {
  const match = raw.match(FRONTMATTER_RE)
  if (!match) return { data: {}, body: raw }
  let data: Record<string, unknown> = {}
  try {
    const loaded = yaml.load(match[1])
    if (loaded && typeof loaded === 'object') data = loaded as Record<string, unknown>
  } catch {
    // Malformed YAML: treat as no frontmatter rather than lose the file.
    return { data: {}, body: raw }
  }
  return { data, body: raw.slice(match[0].length), head: match[0] }
}

const toYaml = (data: Record<string, unknown>) => yaml.dump(data, { lineWidth: -1 })
const sameData = (a: unknown, b: unknown) => toYaml(a as Record<string, unknown>) === toYaml(b as Record<string, unknown>)

/**
 * The original frontmatter with only the changed properties rewritten, so comments, quotes and line
 * breaks stay as they were. Null when that can't be done safely.
 */
function keepHead(head: string, data: Record<string, unknown>): string | null {
  const before = parseDocument(head).data
  if (sameData(before, data)) return head
  const written = head.match(FRONTMATTER_RE)![1]
  const next = head.replace(written, () => keepOriginal(written, toYaml(before), toYaml(data)).trimEnd())
  return sameData(parseDocument(next).data, data) ? next : null
}

/**
 * Recombine frontmatter + body. Empty data => no frontmatter fence. Unknown keys are preserved.
 * Pass the file's original `head` to keep how its frontmatter was written.
 */
export function composeDocument(data: Record<string, unknown>, body: string, head?: string): string {
  const hasData = data && Object.keys(data).length > 0
  if (!hasData) {
    return body.endsWith('\n') ? body : body + '\n'
  }
  const kept = head ? keepHead(head, data) : null
  if (kept) return (kept.endsWith('\n') ? kept : kept + '\n') + (body.endsWith('\n') ? body : body + '\n')
  const yamlStr = toYaml(data).replace(/\n$/, '')
  const sep = body.startsWith('\n') ? '' : '\n'
  let out = `---\n${yamlStr}\n---\n${sep}${body}`
  if (!out.endsWith('\n')) out += '\n'
  return out
}
