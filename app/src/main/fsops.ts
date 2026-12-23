import { mkdir, rename, rm, writeFile, access, readdir } from 'fs/promises'
import { readFileSync, writeFileSync } from 'fs'
import { dirname } from 'path'
import { PlainError } from './plainError'

async function pathExists(p: string): Promise<boolean> {
  try { await access(p); return true } catch { return false }
}

export async function ensureDir(p: string): Promise<void> {
  await mkdir(p, { recursive: true })
}

/** Create a file, making parent dirs; throws if the file already exists (never clobbers). */
export async function createFile(p: string, content: string): Promise<void> {
  if (await pathExists(p)) throw new PlainError('A file with that name already exists.')
  await mkdir(dirname(p), { recursive: true })
  await writeFile(p, content, 'utf-8')
}

export type WriteResult = { ok: true } | { ok: false; changed: string } | { ok: false; gone: true }

/**
 * Write over a file only if it still says what the page last saw. All in one step, so nothing can
 * change the file in between, and a window that is closing doesn't leave it half written.
 */
export function replaceFile(p: string, content: string, expected: string): WriteResult {
  let now: string
  try { now = readFileSync(p, 'utf-8') } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { ok: false, gone: true }
    throw error
  }
  if (now !== expected && now !== content) return { ok: false, changed: now }
  if (now !== content) writeFileSync(p, content, 'utf-8')
  return { ok: true }
}

/** Move/rename; throws if the destination already exists. */
export async function move(from: string, to: string): Promise<void> {
  if (await pathExists(to)) throw new PlainError('Something with that name already exists there.')
  await mkdir(dirname(to), { recursive: true })
  await rename(from, to)
}

/** Recursively delete a file or folder. */
export async function del(p: string): Promise<void> {
  await rm(p, { recursive: true, force: true })
}

/** All folders under root (system-relative), excluding .git and node_modules. */
export async function listFolders(root: string): Promise<string[]> {
  const out: string[] = []
  async function walk(absDir: string, relDir: string): Promise<void> {
    let entries
    try { entries = await readdir(absDir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      if (!e.isDirectory() || e.name === '.git' || e.name === 'node_modules') continue
      const rel = relDir ? `${relDir}/${e.name}` : e.name
      out.push(rel)
      await walk(`${absDir}/${e.name}`, rel)
    }
  }
  await walk(root, '')
  return out
}

/** Hidden folders are left out, except `.claude`, which holds the playbooks and agents. */
const isHidden = (rel: string, name: string): boolean =>
  (name.startsWith('.') && rel !== '.claude') || name === 'node_modules' || rel === '.claude/worktrees'

/** All files a person can open (system-relative). Powers the file list and file search. */
export async function listFiles(root: string): Promise<string[]> {
  const out: string[] = []
  async function walk(absDir: string, relDir: string): Promise<void> {
    let entries
    try { entries = await readdir(absDir, { withFileTypes: true }) } catch { return }
    for (const e of entries) {
      const rel = relDir ? `${relDir}/${e.name}` : e.name
      if (e.isDirectory()) {
        if (isHidden(rel, e.name)) continue
        await walk(`${absDir}/${e.name}`, rel)
      } else if (e.isFile() && !e.name.startsWith('.')) {
        out.push(rel)
      }
    }
  }
  await walk(root, '')
  return out
}
