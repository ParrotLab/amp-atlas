import { describe, it, expect, beforeEach } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, realpathSync, symlinkSync, writeFileSync } from 'fs'
import { homedir, tmpdir } from 'os'
import { join } from 'path'
import { makeAllowedFolders, NOT_ALLOWED, type AllowedFolders } from '../allowedFolders'

let base: string
let system: string
let file: string
let allowed: AllowedFolders

beforeEach(() => {
  base = realpathSync(mkdtempSync(join(tmpdir(), 'amp-allow-')))
  system = join(base, 'sales')
  mkdirSync(join(system, 'docs'), { recursive: true })
  mkdirSync(join(system, '.git', 'hooks'), { recursive: true })
  mkdirSync(join(base, 'sales-private'))
  writeFileSync(join(system, 'docs', 'a.md'), 'a')
  writeFileSync(join(base, 'secret.txt'), 'secret')
  file = join(base, 'data', 'allowed-folders.json')
  allowed = makeAllowedFolders(file)
  allowed.add(system)
})

describe('check', () => {
  it('allows the system folder, its files, and files that don’t exist yet', () => {
    expect(allowed.check(system)).toBe(system)
    expect(allowed.check(join(system, 'docs', 'a.md'))).toBe(join(system, 'docs', 'a.md'))
    expect(allowed.check(join(system, 'new', 'b.md'))).toBe(join(system, 'new', 'b.md'))
  })

  it.each([
    ['a file outside', () => join(base, 'secret.txt')],
    ['a folder whose name starts the same', () => join(base, 'sales-private', 'x.md')],
    ['a path that climbs out', () => `${system}/docs/../../secret.txt`],
    ['the folder above', () => base],
    ['a relative path', () => 'docs/a.md'],
    ['a path with a null character', () => `${system}/a.md\0.png`],
    ['git’s own folder', () => join(system, '.git', 'hooks', 'pre-commit')],
    ['git’s own folder in capitals', () => join(system, '.GIT', 'config')],
    ['something that isn’t text', () => undefined as unknown as string],
  ])('refuses %s', (_name, path) => {
    expect(() => allowed.check(path())).toThrow(NOT_ALLOWED)
  })

  it('refuses links that lead outside, including to files that don’t exist yet', () => {
    symlinkSync(join(base, 'secret.txt'), join(system, 'link.txt'))
    symlinkSync(join(base, 'sales-private'), join(system, 'linked'))
    symlinkSync(join(base, 'nowhere'), join(system, 'dangling'))
    expect(() => allowed.check(join(system, 'link.txt'))).toThrow(NOT_ALLOWED)
    expect(() => allowed.check(join(system, 'linked', 'new.md'))).toThrow(NOT_ALLOWED)
    expect(() => allowed.check(join(system, 'dangling'))).toThrow(NOT_ALLOWED)
  })

  it('allows a system that was added through a link', () => {
    symlinkSync(system, join(base, 'shortcut'))
    const other = makeAllowedFolders(join(base, 'data', 'other.json'))
    other.add(join(base, 'shortcut'))
    expect(other.check(join(base, 'shortcut', 'docs', 'a.md'))).toBe(join(system, 'docs', 'a.md'))
  })
})

describe('checkEntry', () => {
  it('refuses the system folder itself and git’s folder', () => {
    expect(() => allowed.checkEntry(system)).toThrow(NOT_ALLOWED)
    expect(() => allowed.checkEntry(join(system, '.git'))).toThrow(NOT_ALLOWED)
    expect(() => allowed.checkEntry(join(system, 'docs', '..'))).toThrow(NOT_ALLOWED)
    expect(allowed.checkEntry(join(system, 'docs'))).toBe(join(system, 'docs'))
  })

  it('returns a link itself, so deleting it leaves the file it points to', () => {
    symlinkSync(join(system, 'docs', 'a.md'), join(system, 'link.md'))
    expect(allowed.checkEntry(join(system, 'link.md'))).toBe(join(system, 'link.md'))
  })
})

describe('the saved list', () => {
  it('survives a restart, and forgets removed systems', () => {
    expect(makeAllowedFolders(file).list()).toEqual([system])
    allowed.remove(system)
    expect(makeAllowedFolders(file).list()).toEqual([])
  })

  it('allows nothing when the file is damaged', () => {
    writeFileSync(file, '{oops')
    expect(makeAllowedFolders(file).list()).toEqual([])
  })
})

describe('adopt', () => {
  it('carries over existing systems once, skipping missing and overly broad folders', () => {
    const fresh = join(base, 'fresh', 'allowed-folders.json')
    const first = makeAllowedFolders(fresh)
    first.adopt([system, join(base, 'gone'), '/', homedir()])
    expect(first.list()).toEqual([system])
    first.adopt([base])
    expect(first.list()).toEqual([system])
  })

  it('counts as done even when there was nothing to carry over', () => {
    const fresh = join(base, 'fresh', 'allowed-folders.json')
    const first = makeAllowedFolders(fresh)
    first.adopt([])
    expect(existsSync(fresh)).toBe(true)
    first.adopt([system])
    expect(first.list()).toEqual([])
  })
})
