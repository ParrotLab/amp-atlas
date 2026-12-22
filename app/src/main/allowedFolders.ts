import { app } from 'electron'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, statSync, writeFileSync } from 'fs'
import { homedir } from 'os'
import { basename, dirname, isAbsolute, join, parse, relative, resolve, sep } from 'path'
import { PlainError } from './plainError'

/** Shown to people as is, so it stays free of technical words. */
export const NOT_ALLOWED = 'Atlas can only open files in the systems you’ve added to it.'

export interface AllowedFolders {
  list(): string[]
  /** Allow a folder the person picked in the system folder dialog. */
  add(folder: string): void
  remove(folder: string): void
  /**
   * Carry over systems saved before this list existed. Works once per computer: after that the
   * only way to allow a folder is to pick it in the dialog.
   */
  adopt(folders: string[]): void
  /** Return the real path if it is an allowed folder or inside one. Throws otherwise. */
  check(path: string): string
  /**
   * For moving and deleting. Never the system folder itself, and a link counts as the link, not as
   * the file it points to.
   */
  checkEntry(path: string): string
}

/** True when `child` is strictly inside `parent`. Both must already be real paths. */
function isInside(parent: string, child: string): boolean {
  const rel = relative(parent, child)
  return rel !== '' && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel)
}

/**
 * Follow symlinks in the part of the path that exists, then add the rest back. New files don't
 * exist yet, and a link inside a system must not lead outside it.
 */
export function realPath(path: string): string {
  if (typeof path !== 'string' || !isAbsolute(path) || path.includes('\0')) throw new PlainError(NOT_ALLOWED)
  let current = resolve(path)
  const missing: string[] = []
  for (;;) {
    let present = true
    try { lstatSync(current) } catch { present = false }
    // A link to nowhere is present but has no real path, so this throws and the path is refused.
    if (present) {
      try { return join(realpathSync.native(current), ...missing) } catch { throw new PlainError(NOT_ALLOWED) }
    }
    const up = dirname(current)
    if (up === current) throw new PlainError(NOT_ALLOWED)
    missing.unshift(basename(current))
    current = up
  }
}

/** Git's own folder can hold scripts that run by themselves, so files in it are never opened. */
function touchesGitFolder(path: string): boolean {
  return path.split(sep).some((part) => part.toLowerCase() === '.git')
}

export function makeAllowedFolders(file: string): AllowedFolders {
  let folders: string[] = []
  try {
    const saved: unknown = JSON.parse(readFileSync(file, 'utf-8'))
    if (Array.isArray(saved)) folders = saved.filter((f): f is string => typeof f === 'string')
  } catch { /* first run, or unreadable: nothing is allowed until a folder is picked */ }

  const save = (): void => {
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(`${file}.tmp`, JSON.stringify(folders, null, 2))
    renameSync(`${file}.tmp`, file)
  }

  const add = (folder: string): void => {
    const real = realPath(folder)
    if (!statSync(real).isDirectory()) throw new PlainError(NOT_ALLOWED)
    if (!folders.includes(real)) folders.push(real)
  }

  const check = (path: string): string => {
    const real = realPath(path)
    const root = folders.find((f) => real === f || isInside(f, real))
    if (!root || touchesGitFolder(relative(root, real))) throw new PlainError(NOT_ALLOWED)
    return real
  }

  return {
    list: () => [...folders],
    add: (folder) => { add(folder); save() },
    remove: (folder) => {
      let real = folder
      try { real = realPath(folder) } catch { /* the folder may be gone already */ }
      folders = folders.filter((f) => f !== real && f !== folder)
      save()
    },
    adopt: (candidates) => {
      if (existsSync(file)) return
      for (const folder of candidates) {
        try {
          const real = realPath(folder)
          // Too broad to be a system, so the person has to pick it again themselves.
          if (real === parse(real).root || real === realPath(homedir())) continue
          add(folder)
        } catch { /* moved or deleted since */ }
      }
      save()
    },
    check,
    checkEntry: (path) => {
      if (typeof path !== 'string' || !isAbsolute(path)) throw new PlainError(NOT_ALLOWED)
      const entry = resolve(path)
      const name = basename(entry)
      const real = join(check(dirname(entry)), name)
      if (!name || touchesGitFolder(name) || folders.includes(real)) throw new PlainError(NOT_ALLOWED)
      return real
    },
  }
}

// App-wide singleton, stored next to the sign-in token in Electron's userData.
let singleton: AllowedFolders | null = null
export function allowedFolders(): AllowedFolders {
  if (!singleton) singleton = makeAllowedFolders(join(app.getPath('userData'), 'allowed-folders.json'))
  return singleton
}
