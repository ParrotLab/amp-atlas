import { existsSync, readFileSync } from 'fs'
import { join, resolve, sep } from 'path'
import type { SimpleGit } from 'simple-git'
import type { ChangedFile } from '../shared/drafts/submitCheck'
import { describePrivate, findPrivate, type AddedLine, type PrivateThing } from '../shared/guardrails/findPrivate'
import { baseName } from './draftOps'
import { openRepo } from './git'
import { takeTurns } from './gitLock'
import { PlainError } from './plainError'

/** Shown to people as is. */
export class HasKeyError extends PlainError {
  constructor(things: PrivateThing[]) {
    super(`Not sent, because there’s ${describePrivate(things[0])}${things.length > 1 ? `, and ${things.length - 1} more` : ''}. Take it out and try again. If it’s a real key, replace it with a new one too.`)
  }
}

/** Settings a person may have that would change how Git writes a comparison. */
const PLAIN = ['--no-ext-diff', '--no-textconv', '--no-color', '--no-renames', '--unified=0', '--src-prefix=a/', '--dst-prefix=b/']
const git = (folder: string): SimpleGit => openRepo(folder)

/** Where the draft and the Live Version last agreed. */
async function startOf(repo: SimpleGit, version = 'HEAD'): Promise<{ start: string; live: string }> {
  const { all } = await repo.branch(['-a'])
  const base = baseName(all)
  const live = all.includes(`remotes/origin/${base}`) ? `origin/${base}` : base
  return { start: (await repo.raw(['merge-base', version, live])).trim(), live }
}

const untracked = async (repo: SimpleGit): Promise<string[]> =>
  (await repo.raw(['ls-files', '--others', '--exclude-standard', '-z'])).split('\0').filter(Boolean)

/** Every file this draft adds, changes or removes, saved or not. With a version, only what's saved in it. */
export async function changedFiles(folder: string, version?: string): Promise<ChangedFile[]> {
  const repo = git(folder)
  const { start } = await startOf(repo, version)
  const out = (await repo.raw(['diff', '--name-status', '--no-renames', '-z', start, ...(version ? [version] : [])])).split('\0')
  const files: ChangedFile[] = []
  for (let i = 0; i + 1 < out.length; i += 2) files.push({ path: out[i + 1], change: out[i] === 'A' ? 'added' : out[i] === 'D' ? 'removed' : 'changed' })
  if (!version) for (const path of await untracked(repo)) files.push({ path, change: 'added' })
  return files.sort((a, b) => a.path.localeCompare(b.path))
}

/** Read the added lines out of a Git comparison. */
export function addedLines(patch: string): AddedLine[] {
  const added: AddedLine[] = []
  let file = ''
  let line = 0
  let left = 0
  for (const text of patch.split('\n')) {
    if (left > 0 && text.startsWith('+')) { added.push({ file, line, text: text.slice(1) }); line++; left--; continue }
    const part = /^@@ -\S+ \+(\d+)(?:,(\d+))? @@/.exec(text)
    if (part) { line = Number(part[1]); left = part[2] === undefined ? 1 : Number(part[2]); continue }
    if (left === 0 && text.startsWith('+++ ')) file = text.slice(4).replace(/\t$/, '').replace(/^b\//, '')
  }
  return added
}

const compare = (repo: SimpleGit, args: string[]): Promise<string> => repo.raw(['-c', 'core.quotePath=false', ...args])

/** Keys and private details in what the draft adds, as its files are now or in one saved version. */
export async function findInDraft(folder: string, version?: string): Promise<PrivateThing[]> {
  const repo = git(folder)
  const { start } = await startOf(repo, version)
  const added = addedLines(await compare(repo, ['diff', ...PLAIN, start, ...(version ? [version] : [])]))
  for (const file of version ? [] : await untracked(repo)) {
    let text = ''
    try { text = readFileSync(join(folder, file), 'utf-8') } catch { continue }
    if (!text.includes('\0')) text.split('\n').forEach((t, i) => added.push({ file, line: i + 1, text: t }))
  }
  return findPrivate(added)
}

/**
 * The last check before anything leaves this computer. A key in the draft's files stops it. A key
 * that was saved and later taken out would still travel with the older save, so the saves that
 * haven't been sent yet are combined into one without it. The files stay exactly as they are.
 */
export function makeSafeToSend(folder: string, branch: string): Promise<void> {
  return takeTurns(folder, async () => {
    const repo = git(folder)
    const { start, live } = await startOf(repo)
    const keysIn = async (args: string[]) => findPrivate(addedLines(await compare(repo, args))).filter((t) => t.level === 'key')

    const now = await keysIn(['diff', ...PLAIN, start, 'HEAD'])
    if (now.length) throw new HasKeyError(now)

    const { all } = await repo.branch(['-a'])
    const sent = all.includes(`remotes/origin/${branch}`) ? `origin/${branch}` : null
    const unsent = ['HEAD', '--not', live, ...(sent ? [sent] : [])]
    const earlier = await keysIn(['log', '-p', '--no-merges', '--format=', ...PLAIN, ...unsent])
    if (!earlier.length) return

    const isPartOf = async (a: string, b: string) => (await repo.raw(['rev-list', '--count', a, '--not', b])).trim() === '0'
    // Someone else added to this draft on GitHub, so its saves can't be combined here.
    if (sent && !await isPartOf(sent, 'HEAD')) throw new HasKeyError(earlier)
    const parents = sent ? [sent, ...(await isPartOf(start, sent) ? [] : [start])] : [start]
    const combined = (await repo.raw(['commit-tree', 'HEAD^{tree}', ...parents.flatMap((p) => ['-p', p]), '-m', 'Saved changes'])).trim()
    await repo.raw(['reset', '--soft', combined])
  })
}

/** A file in the folder, never one outside it. */
export const insideOf = (folder: string) => {
  const at = (path: string): string | null => {
    const full = resolve(folder, path)
    return full.startsWith(resolve(folder) + sep) ? full : null
  }
  return {
    read: (path: string): string | null => { const full = at(path); try { return full && readFileSync(full, 'utf-8') } catch { return null } },
    exists: (path: string): boolean => { const full = at(path); return !!full && existsSync(full) },
  }
}

/** The documents a draft adds or changes, read from one saved version instead of from a folder. */
export async function filesIn(folder: string, version: string, files: ChangedFile[]): Promise<{ read: (path: string) => string | null; exists: (path: string) => boolean }> {
  const repo = git(folder)
  const texts = new Map<string, string>()
  await Promise.all(files.filter((f) => f.change !== 'removed' && /\.(md|ya?ml)$/i.test(f.path)).map(async ({ path }) => {
    texts.set(path, await repo.raw(['show', `${version}:${path}`]))
  }))
  const all = new Set<string>()
  for (const path of (await repo.raw(['ls-tree', '-r', '--name-only', '-z', version])).split('\0')) {
    for (let at = path; at && !all.has(at); at = at.slice(0, Math.max(at.lastIndexOf('/'), 0))) all.add(at)
  }
  return { read: (path) => texts.get(path) ?? null, exists: (path) => all.has(path.replace(/\/+$/, '')) }
}

/** A file as it was when the draft started. */
export async function textBefore(folder: string, path: string): Promise<string> {
  const repo = git(folder)
  return repo.raw(['show', `${(await startOf(repo)).start}:${path}`])
}
