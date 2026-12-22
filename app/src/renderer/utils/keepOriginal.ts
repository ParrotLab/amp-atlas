import { diffIndices } from 'node-diff3'

/**
 * Keep a file's own formatting when someone edits it in Atlas.
 *
 * The editor can't hold everything a markdown file contains. Turning a file into an editor document
 * and back changes spacing, tables, links and list markers across the whole file, and drops what it
 * has no way to show, such as HTML comments. So we never save what the editor gives us as is. We work
 * out what the person changed (`before` → `after`, both written by the editor) and make only that
 * change to the file as it was (`original`).
 *
 * Lines first, then word by word inside the lines that changed.
 */
export function keepOriginal(original: string, before: string, after: string): string {
  // The editor keeps an empty line at the end to type on. It isn't part of the file.
  const base = plainForm(before.trimEnd(), original)
  const edited = plainForm(after.trimEnd(), original)
  if (base === edited) return original
  return patch(splitLines(original), splitLines(base), splitLines(edited), (o, b, e) =>
    patch(splitWords(o), splitWords(b), splitWords(e), (_o, _b, words) => words))
}

/**
 * Make the change `before` → `after` to `original`. Each change goes where the matching text sits in
 * `original`. Only pieces with letters or digits are matched: blank lines, spaces and table rules
 * look alike everywhere, and matching on them can put a change in the wrong place.
 */
function patch(original: string[], before: string[], after: string[], replace: (original: string, before: string, after: string) => string): string {
  const place = matchPlaces(original, before)
  let out = ''
  let nextOriginal = 0
  for (const c of wholeChanges(before, after, place, original.length)) {
    out += original.slice(nextOriginal, c.originalStart).join('')
    const added = replace(
      original.slice(c.originalStart, c.originalEnd).join(''),
      before.slice(c.beforeStart, c.beforeEnd).join(''),
      after.slice(c.afterStart, c.afterEnd).join(''),
    )
    // A new paragraph keeps the blank lines around it, even where the original had none. Without them
    // it would become part of the list or paragraph next to it.
    const isNew = c.originalStart === c.originalEnd && added.trim() !== ''
    if (isNew && after[c.afterStart - 1] === '\n' && out && !out.endsWith('\n\n')) out += '\n'
    out += added
    if (isNew && after[c.afterEnd] === '\n' && original[c.originalEnd] !== '\n' && !added.endsWith('\n\n')) out += '\n'
    nextOriginal = c.originalEnd
  }
  return out + original.slice(nextOriginal).join('')
}

interface Change {
  beforeStart: number; beforeEnd: number
  afterStart: number; afterEnd: number
  originalStart: number; originalEnd: number
}

/** The changes, each widened until both of its edges have a known place in the original. */
function wholeChanges(before: string[], after: string[], place: (number | undefined)[], originalLength: number): Change[] {
  const edits = diffIndices(before, after).map(({ buffer1: [start, length], buffer2: [afterStart, afterLength] }) =>
    ({ start, end: start + length, afterStart, afterEnd: afterStart + afterLength }))
  const known = (i: number) => place[i] !== undefined

  // Ranges of `before`, and the first and last edit in each. Ranges that run into each other are joined.
  const ranges: { start: number; end: number; first: number; last: number }[] = []
  for (let i = 0; i < edits.length; i++) {
    let r = { start: edits[i].start, end: edits[i].end, first: i, last: i }
    const isAddition = r.start === r.end
    if (!isAddition || !(known(r.start - 1) || known(r.start))) {
      const previous = ranges[ranges.length - 1]
      const floor = previous?.end ?? 0
      if (isAddition || !known(r.start)) while (r.start > floor && !known(r.start - 1)) r.start--
      if (previous && r.start === floor && !known(floor - 1) && !known(floor)) {
        r = { ...r, start: previous.start, first: previous.first }
        ranges.pop()
      }
      if (isAddition || !known(r.end - 1)) {
        while (r.end < before.length && !known(r.end)) {
          r.end++
          while (r.last + 1 < edits.length && edits[r.last + 1].start < r.end) r.end = Math.max(r.end, edits[++r.last].end)
        }
        // An addition right where this range ends belongs to it.
        while (r.last + 1 < edits.length && edits[r.last + 1].end === r.end) r.last++
      }
    }
    i = r.last
    ranges.push(r)
  }

  return ranges.map(({ start, end, first, last }) => {
    const originalStart = start === end
      ? (known(start - 1) ? place[start - 1]! + 1 : place[start]!)
      : known(start) ? place[start]! : start > 0 ? place[start - 1]! + 1 : 0
    const originalEnd = start === end ? originalStart
      : known(end - 1) ? place[end - 1]! + 1 : end < before.length ? place[end]! : originalLength
    return {
      beforeStart: start, beforeEnd: end, originalStart, originalEnd,
      afterStart: start - edits[first].start + edits[first].afterStart,
      afterEnd: end - edits[last].end + edits[last].afterEnd,
    }
  })
}

/** For each piece of `before`, where it is in `original`, if it can be told. */
function matchPlaces(original: string[], before: string[]): (number | undefined)[] {
  const key = (side: string) => (piece: string, i: number) => piece.replace(/[^\p{L}\p{N}]+/gu, '') || `${side} ${i}`
  const place: (number | undefined)[] = before.map((_, i) => i)
  let shift = 0
  let from = 0
  const matched = (to: number) => { for (let i = from; i < to; i++) place[i] = i + shift }
  for (const { buffer1: [start, length], buffer2: [originalStart, originalLength] } of diffIndices(before.map(key('before')), original.map(key('original')))) {
    matched(start)
    place.fill(undefined, start, start + length)
    from = start + length
    shift = originalStart + originalLength - from
  }
  matched(before.length)
  return place
}

/** Lines with their line break. The last line always gets one, so adding text after it is a clean change. */
const splitLines = (text: string): string[] => (text.endsWith('\n') ? text : text + '\n').match(/[^\n]*\n/g) ?? []

const splitWords = (text: string): string[] => text.match(/<[^<>\n]+>|[\p{L}\p{N}]+|\n|[^\S\n]+|./gsu) ?? []

/**
 * Undo three habits of the editor, so the text is closer to what people write. It pads table columns
 * to line up, so one longer cell would change every row. It writes a bare address as a link to itself,
 * which is only undone when the file didn't have it that way.
 * And it writes an empty line as `&nbsp;`.
 */
function plainForm(markdown: string, original: string): string {
  let inCode = false
  return markdown.split('\n').map(line => {
    if (/^\s*(```|~~~)/.test(line)) inCode = !inCode
    if (inCode) return line
    if (line === '&nbsp;') return ''
    const plain = line.replace(/\[([^[\]\s]+)\]\((?:mailto:)?\1\)/g, (link, address: string) => original.includes(link) ? link : address)
    if (!/^\s*\|.*\|\s*$/.test(plain)) return plain
    if (/^[\s|:-]+$/.test(plain) && plain.includes('--')) return plain.replace(/-{3,}/g, '---').replace(/ +/g, '')
    return plain.replace(/ {2,}\|/g, ' |').replace(/\| {2,}(?=\S)/g, '| ')
  }).join('\n')
}
