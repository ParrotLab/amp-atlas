import { parse } from 'yaml'
import type { ReviewPlan } from '../company/review'
import type { PrivateThing } from '../guardrails/findPrivate'

export interface ChangedFile { path: string; change: 'added' | 'changed' | 'removed' }

/** One thing Atlas looked at before a draft is sent. */
export interface Check {
  about: string
  problems: { file: string; message: string }[]
  /** Set when the draft can't be sent or published until these are fixed. */
  blocks?: boolean
}

/** Everything the submit form shows about a draft. */
export interface SubmitCheck {
  files: ChangedFile[]
  /** Null when the system isn't in a company's settings. */
  plan: ReviewPlan | null
  checks: Check[]
  found: PrivateThing[]
}

/** A file's properties, or why they can't be read. Files without any are fine. */
function propertiesProblem(text: string): string | null {
  const head = /^\uFEFF?---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)?.[1]
  if (head === undefined) return null
  try {
    const data: unknown = parse(head, { prettyErrors: false, logLevel: 'error' })
    return data === null || (typeof data === 'object' && !Array.isArray(data)) ? null : 'The properties aren’t a list of names and values.'
  } catch { return 'The properties can’t be read. Often it’s a colon in a line that needs quotes.' }
}

/** Files in this system that a document links to, by path from the top of the system. */
export function linkedFiles(path: string, text: string): string[] {
  const prose = text.replace(/^(`{3,}|~{3,})[\s\S]*?^\1/gm, '').replace(/`[^`\n]*`/g, '')
  const folder = path.split('/').slice(0, -1)
  const links = [...prose.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+["'][^)]*)?\)/g)].map((m) => m[1])
  return links.flatMap((link) => {
    if (/^(?:[a-z][a-z\d+.-]*:|\/|#)/i.test(link)) return []
    let target = link.replace(/[?#].*$/, '')
    try { target = decodeURIComponent(target) } catch { /* as written */ }
    // Something to fill in, not a file.
    if (!target || /[{}<>[\]*]/.test(target)) return []
    const parts = [...folder]
    for (const part of target.split('/')) {
      if (part === '..') { if (!parts.length) return []; parts.pop() }
      else if (part && part !== '.') parts.push(part)
    }
    return [parts.join('/')]
  })
}

/** Look over the documents a draft adds or changes. Nothing here stops anyone from sending it. */
export function checkFiles(files: ChangedFile[], read: (path: string) => string | null, exists: (path: string) => boolean): Check[] {
  const properties: Check = { about: 'Properties can be read', problems: [] }
  const links: Check = { about: 'Links lead somewhere', problems: [] }
  const names: Check = { about: 'New playbooks are named the usual way', problems: [] }
  for (const { path, change } of files) {
    if (change === 'removed' || !/\.md$/i.test(path)) continue
    const text = read(path)
    if (text === null) continue
    const problem = propertiesProblem(text)
    if (problem) properties.problems.push({ file: path, message: problem })
    const missing = [...new Set(linkedFiles(path, text))].filter((file) => !exists(file))
    if (missing.length) links.problems.push({ file: path, message: `There’s nothing at ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''}.` })
    const id = change === 'added' ? /^\.claude\/skills\/([^/]+)\/SKILL\.md$/.exec(path)?.[1] : undefined
    if (id && !/^(?:[a-z0-9-]+__)?[a-z0-9-]+-(?:playbook|sop)$/.test(id)) names.problems.push({ file: path, message: 'Names look like sub-system__name-playbook, or -sop for steps a person follows.' })
  }
  return [properties, links, names]
}
