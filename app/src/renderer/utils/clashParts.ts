import { diff3Merge } from 'node-diff3'
import type { ClashFile } from '../../shared/drafts/liveUpdate'

/** A stretch of a file that changed in both versions, for the person to decide. */
export interface ClashPart {
  published: string
  yours: string
  /** Both changes in one text. `together` when they fit in the same words, `after` when one follows the other. */
  both: { text: string; how: 'together' | 'after' } | null
  /** The heading this part is under. */
  under: string | null
}
type Piece = string | ClashPart

const splitLines = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? []
const splitWords = (text: string): string[] => text.match(/[\p{L}\p{N}’']+|\s+|./gsu) ?? []

function combine(before: string, published: string, yours: string): ClashPart['both'] {
  const words = diff3Merge(splitWords(published), splitWords(before), splitWords(yours), { excludeFalseConflicts: true })
  if (before.trim() && words.every(w => w.ok)) {
    const text = words.flatMap(w => w.ok ?? []).join('')
    return text === published || text === yours ? null : { text, how: 'together' }
  }
  // Two additions in the same place can simply both stay. Two rewrites of the same words can't.
  if (before.trim() || !published.trim() || !yours.trim()) return null
  return { text: (published.endsWith('\n') ? published : published + '\n') + yours, how: 'after' }
}

/** The file in order: text that's settled, and the parts to choose. */
export function readParts({ before, published, yours }: ClashFile): Piece[] {
  let under: string | null = null
  return diff3Merge(splitLines(published ?? ''), splitLines(before ?? ''), splitLines(yours ?? ''), { excludeFalseConflicts: true }).map(region => {
    if (region.ok) {
      for (const line of region.ok) under = /^#{1,6}\s+(.+?)\s*$/.exec(line)?.[1] ?? under
      return region.ok.join('')
    }
    const { a, o, b } = region.conflict!
    const [theirs, original, mine] = [a.join(''), o.join(''), b.join('')]
    return { published: theirs, yours: mine, both: combine(original, theirs, mine), under }
  })
}

/** Put a file back together, with the chosen text for each part in order. */
export function joinParts(pieces: Piece[], chosen: string[]): string {
  let next = 0
  return pieces.map((piece, i) => {
    if (typeof piece === 'string') return piece
    const text = chosen[next++]
    // Typed text often has no line break at the end, and the next line must not run into it.
    const endsLine = [piece.published, piece.yours].some(t => t.endsWith('\n')) || i < pieces.length - 1
    return text && endsLine && !text.endsWith('\n') ? text + '\n' : text
  }).join('')
}
