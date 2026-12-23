import { diff3Merge } from 'node-diff3'

const LINE = /^last-updated:[ \t]*(\S*).*$/m
const splitLines = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? []

/** The “last-updated” line of a file's properties, or null when it has none. */
function dateLine(text: string): { line: string; date: string } | null {
  const properties = /^---\r?\n[\s\S]*?\r?\n---/.exec(text)?.[0]
  const match = properties && LINE.exec(properties)
  return match ? { line: match[0], date: match[1] } : null
}

interface Versions { before: string | null; yours: string | null; published: string | null }

/**
 * Atlas sets “last-updated” on every edit, so two people working on one file always both change it.
 * That's never something to ask about: use the newer date everywhere.
 */
export function sameDate<V extends Versions>(versions: V): V {
  const { before, yours, published } = versions
  if (before === null || yours === null || published === null) return versions
  const [a, b, c] = [before, yours, published].map(dateLine)
  if (!a || !b || !c) return versions
  const { line } = b.date > c.date ? b : c
  return {
    ...versions,
    before: before.replace(a.line, () => line),
    yours: yours.replace(b.line, () => line),
    published: published.replace(c.line, () => line),
  }
}

/** Both sides' changes in one text when the date was all they clashed on. Otherwise null. */
export function combineDates(versions: Versions): string | null {
  const same = sameDate(versions)
  if (same === versions) return null
  const parts = diff3Merge(splitLines(same.published!), splitLines(same.before!), splitLines(same.yours!), { excludeFalseConflicts: true })
  return parts.every((p) => p.ok) ? parts.flatMap((p) => p.ok!).join('') : null
}
