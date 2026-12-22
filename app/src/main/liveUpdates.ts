import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'fs'
import { dirname, join } from 'path'
import type { SimpleGit } from 'simple-git'
import type { Clash, ClashChoice, ClashFile, LiveUpdate } from '../shared/drafts/liveUpdate'
import { baseName } from './draftOps'
import { openRepo } from './git'
import { clearStaleIndexLock, takeTurns } from './gitLock'
import { PlainError } from './plainError'

/** Shown to people as is. */
export class ChangedAgainError extends PlainError {
  constructor() { super('The Live Version or your draft changed again while you were choosing. Look at the choices once more.') }
}

interface Side { id: string; mode: string }
interface Overlap { path: string; before?: Side; yours?: Side; published?: Side }

/** How the update reads in a draft's history. */
const MESSAGE = 'Brought in published changes'

const lines = (text: string, by = '\n'): string[] => text.split(by).filter(Boolean)

async function liveOf(git: SimpleGit): Promise<string | null> {
  const { all } = await git.branch(['-a'])
  const base = baseName(all)
  return all.includes(`remotes/origin/${base}`) ? (await git.revparse([`origin/${base}`])).trim() : null
}

/** Try the update on paper: the files where both sides changed the same part. Touches nothing. */
async function overlaps(git: SimpleGit, draft: string, live: string): Promise<Overlap[]> {
  const out = await git.raw(['merge-tree', '--write-tree', '--no-messages', '-z', draft, live])
  const found = new Map<string, Overlap>()
  // The first entry is the combined tree. Each one after it is "mode id stage<tab>path".
  for (const entry of lines(out, '\0').slice(1)) {
    const match = /^(\d+) (\S+) ([123])\t([\s\S]+)$/.exec(entry)
    if (!match) continue
    const [, mode, id, stage, path] = match
    const overlap = found.get(path) ?? { path }
    overlap[stage === '1' ? 'before' : stage === '2' ? 'yours' : 'published'] = { id, mode }
    found.set(path, overlap)
  }
  return [...found.values()]
}

/** Who published something the draft doesn't have, newest first. */
async function publishers(git: SimpleGit, live: string, paths: string[] = []): Promise<{ name: string; at: string }[]> {
  const log = await git.raw(['log', '--no-merges', '--format=%an%x1f%aI', `HEAD..${live}`, '--', ...paths])
  return lines(log).map((line) => { const [name, at] = line.split('\x1f'); return { name, at } })
}

async function unsavedFiles(git: SimpleGit): Promise<Set<string>> {
  const status = await git.status()
  return new Set(status.files.flatMap((f) => f.from ? [f.path, f.from] : [f.path]))
}

/**
 * Bring what was published into a draft. Only looks at what this computer already downloaded, and
 * only changes the draft when nothing clashes. With `apply` false it only reports a clash.
 */
export function bringIn(folder: string, apply: boolean): Promise<LiveUpdate> {
  return takeTurns(folder, async () => {
    const git = openRepo(folder)
    const live = await liveOf(git)
    if (!live || (await git.raw(['rev-list', '--count', `HEAD..${live}`])).trim() === '0') return { state: 'current' }

    const by = [...new Set((await publishers(git, live)).map((p) => p.name))]
    const clashing = await overlaps(git, 'HEAD', live)
    if (clashing.length) {
      const people = await publishers(git, live, clashing.map((c) => c.path))
      return { state: 'clash', by: [...new Set(people.map((p) => p.name))], files: clashing.map((c) => c.path) }
    }
    if (!apply) return { state: 'current' }

    const incoming = lines(await git.raw(['diff', '--name-only', '--no-renames', '-z', `HEAD...${live}`]), '\0')
    const unsaved = await unsavedFiles(git)
    // A new folder is listed as "folder/", so compare by what it could hold too.
    if (incoming.some((path) => unsaved.has(path) || [...unsaved].some((u) => u.endsWith('/') && path.startsWith(u)))) return { state: 'unsaved' }

    await clearStaleIndexLock(folder)
    await git.raw(['merge', '-m', MESSAGE, live])
    return { state: 'updated', by }
  })
}

/** Everything needed to show the choices for a draft that clashes. The draft has to be saved. */
export async function readClash(folder: string): Promise<Clash> {
  const git = openRepo(folder)
  const live = await liveOf(git)
  const draft = (await git.revparse(['HEAD'])).trim()
  if (!live) return { live: '', draft, files: [] }

  const files: ClashFile[] = []
  for (const { path, before, yours, published } of await overlaps(git, draft, live)) {
    const sides = [before, yours, published].map((side) => side ?? null)
    const regular = sides.every((side) => !side || side.mode.startsWith('100'))
    const texts = regular ? await Promise.all(sides.map((side) => side && git.raw(['cat-file', 'blob', side.id]))) : [null, null, null]
    const isText = regular && texts.every((text) => text === null || !/[\0\uFFFD]/.test(text))
    const [newest] = await publishers(git, live, [path])
    files.push({
      path, isText,
      // For other files the text only says whether that side still has the file.
      before: isText ? texts[0] : before ? '' : null,
      yours: isText ? texts[1] : yours ? '' : null,
      published: isText ? texts[2] : published ? '' : null,
      publishedBy: newest?.name ?? '', publishedAt: newest?.at ?? '',
    })
  }
  return { live, draft, files }
}

/** Finish an update with the person's choices. If anything goes wrong the draft is as it was. */
export function settleClash(folder: string, { live, draft }: Pick<Clash, 'live' | 'draft'>, choices: ClashChoice[]): Promise<void> {
  return takeTurns(folder, async () => {
    const git = openRepo(folder)
    if ((await git.revparse(['HEAD'])).trim() !== draft || await liveOf(git) !== live) throw new ChangedAgainError()
    if ((await unsavedFiles(git)).size) throw new ChangedAgainError()
    const clashing = await overlaps(git, draft, live)
    const chosen = new Map(choices.map((c) => [c.path, c]))
    if (clashing.length !== chosen.size || !clashing.every((c) => chosen.has(c.path))) throw new ChangedAgainError()

    await clearStaleIndexLock(folder)
    try {
      // Stops at the clashes, which is an error to simple-git and expected here.
      await git.raw(['merge', '-m', MESSAGE, '--no-ff', live]).catch(() => '')
      for (const { path, yours, published } of clashing) {
        const choice = chosen.get(path)!
        if ('text' in choice) {
          const file = join(folder, path)
          rmSync(file, { recursive: true, force: true })   // so a link is replaced, not written through
          mkdirSync(dirname(file), { recursive: true })
          writeFileSync(file, choice.text)
          if ((yours ?? published)?.mode === '100755') chmodSync(file, 0o755)
          await git.raw(['add', '--force', '--', path])
        } else if (choice.keep === 'yours' ? yours : published) {
          await git.raw(['checkout', choice.keep === 'yours' ? '--ours' : '--theirs', '--', path])
          await git.raw(['add', '--force', '--', path])
        } else {
          await git.raw(['rm', '--quiet', '--force', '--ignore-unmatch', '--', path])
        }
      }
      if ((await git.raw(['diff', '--name-only', '--diff-filter=U'])).trim()) throw new Error('Some choices are missing.')
      await git.raw(['commit', '--no-edit'])
    } catch (error) {
      await git.raw(['merge', '--abort']).catch(() => '')
      throw error
    }
  })
}
