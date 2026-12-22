import { readFile, stat } from 'fs/promises'
import { join } from 'path'
import { listFiles } from './fsops'

export interface TextHit {
  /** The file, by its path inside the system. */
  path: string
  /** The line the words were found on, shortened around them. */
  line: string
}

const MOST = 20
const BIGGEST = 500_000
const AROUND = 60

/** The part of a line around the words, so the match shows in one short row. */
function shorten(line: string, at: number, length: number): string {
  const start = Math.max(0, at - AROUND)
  const end = Math.min(line.length, at + length + AROUND)
  return `${start > 0 ? '…' : ''}${line.slice(start, end).trim()}${end < line.length ? '…' : ''}`
}

/** Find words inside a system's documents. Capital letters don't matter, and each file counts once. */
export async function searchText(folder: string, query: string): Promise<TextHit[]> {
  const wanted = query.trim().toLowerCase()
  if (wanted.length < 3) return []
  const hits: TextHit[] = []
  for (const path of (await listFiles(folder)).filter((f) => /\.(md|ya?ml|txt)$/i.test(f)).sort()) {
    try {
      const file = join(folder, path)
      if ((await stat(file)).size > BIGGEST) continue
      for (const line of (await readFile(file, 'utf-8')).split('\n')) {
        const at = line.toLowerCase().indexOf(wanted)
        if (at < 0) continue
        hits.push({ path, line: shorten(line, at, wanted.length) })
        break
      }
    } catch { /* removed a moment ago */ }
    if (hits.length >= MOST) break
  }
  return hits
}
