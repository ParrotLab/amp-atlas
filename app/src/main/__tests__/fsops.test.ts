import { describe, it, expect } from 'vitest'
import { mkdtempSync, existsSync, writeFileSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { ensureDir, createFile, move, del, listFolders, listFiles, replaceFile } from '../fsops'

function tmp(): string { return mkdtempSync(join(tmpdir(), 'amp-fs-')) }

describe('fsops', () => {
  it('ensureDir creates nested dirs', async () => {
    const d = tmp()
    await ensureDir(join(d, 'a/b/c'))
    expect(existsSync(join(d, 'a/b/c'))).toBe(true)
  })

  it('createFile writes content and creates parents; errors if it exists', async () => {
    const d = tmp()
    const f = join(d, 'work/x/pitch.md')
    await createFile(f, 'hi')
    expect(readFileSync(f, 'utf-8')).toBe('hi')
    await expect(createFile(f, 'again')).rejects.toThrow()
  })

  it('move renames/moves and errors if the target exists', async () => {
    const d = tmp()
    writeFileSync(join(d, 'a.md'), '1')
    await move(join(d, 'a.md'), join(d, 'sub/b.md'))
    expect(existsSync(join(d, 'sub/b.md'))).toBe(true)
    expect(existsSync(join(d, 'a.md'))).toBe(false)
    writeFileSync(join(d, 'c.md'), '2')
    await expect(move(join(d, 'c.md'), join(d, 'sub/b.md'))).rejects.toThrow()
  })

  it('del removes files and folders recursively', async () => {
    const d = tmp()
    await createFile(join(d, 'work/x/pitch.md'), 'hi')
    await del(join(d, 'work/x'))
    expect(existsSync(join(d, 'work/x'))).toBe(false)
  })

  it('listFolders returns nested folders (relative), excluding .git', async () => {
    const d = tmp()
    await ensureDir(join(d, 'work/x'))
    await ensureDir(join(d, 'reference'))
    await ensureDir(join(d, '.git/objects'))
    const folders = await listFolders(d)
    expect(folders).toContain('work')
    expect(folders).toContain('work/x')
    expect(folders).toContain('reference')
    expect(folders.some(f => f.startsWith('.git'))).toBe(false)
  })

  it('replaceFile writes only over the text it was told to expect', async () => {
    const d = tmp()
    const f = join(d, 'plan.md')
    writeFileSync(f, 'one')
    expect(replaceFile(f, 'two', 'one')).toEqual({ ok: true })
    expect(replaceFile(f, 'three', 'one')).toEqual({ ok: false, changed: 'two' })
    expect(readFileSync(f, 'utf-8')).toBe('two')
    expect(replaceFile(join(d, 'gone.md'), 'x', 'y')).toEqual({ ok: false, gone: true })
    expect(existsSync(join(d, 'gone.md'))).toBe(false)
  })

  it('listFiles returns nested files (relative), excluding hidden dirs + node_modules', async () => {
    const d = tmp()
    await createFile(join(d, 'README.md'), '1')
    await createFile(join(d, 'reference/foo.md'), '2')
    await createFile(join(d, 'work/x/pitch.md'), '3')
    await createFile(join(d, '.git/config'), 'x')
    await createFile(join(d, 'node_modules/pkg/index.js'), 'x')
    await createFile(join(d, '.claude/skills/a/SKILL.md'), 'x')
    await createFile(join(d, '.claude/worktrees/b/README.md'), 'x')
    const files = await listFiles(d)
    expect(files).toContain('README.md')
    expect(files).toContain('reference/foo.md')
    expect(files).toContain('work/x/pitch.md')
    expect(files.filter(f => f.startsWith('.claude'))).toEqual(['.claude/skills/a/SKILL.md'])
    expect(files.some(f => f.startsWith('.git'))).toBe(false)
    expect(files.some(f => f.startsWith('node_modules'))).toBe(false)
  })
})
