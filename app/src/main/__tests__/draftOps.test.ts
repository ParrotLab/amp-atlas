import { describe, it, expect } from 'vitest'
import { mkdtempSync, writeFileSync, existsSync, readFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { simpleGit } from 'simple-git'
import { bringInAdded, ChangedElsewhereError, slugifyDraft, listAdoptableBranches, updateFromLive, refreshMain } from '../draftOps'

async function tempRepo(): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'amp-'))
  const git = simpleGit(dir)
  await git.init()
  await git.addConfig('user.email', 't@t.com')
  await git.addConfig('user.name', 'T')
  await git.checkoutLocalBranch('main')
  writeFileSync(join(dir, 'readme.md'), '# hi\n')
  await git.add('-A')
  await git.commit('init')
  return dir
}

describe('slugifyDraft', () => {
  it('slugifies with a draft/ prefix', () => {
    expect(slugifyDraft('My Cool Draft')).toBe('draft/my-cool-draft')
  })
  it('strips leading/trailing separators', () => {
    expect(slugifyDraft('  Hello!! ')).toBe('draft/hello')
  })
})

describe('listAdoptableBranches', () => {
  it('returns local branches except main/master', async () => {
    const dir = await tempRepo()
    const git = simpleGit(dir)
    await git.branch(['feature-a'])
    await git.branch(['feature-b'])
    const names = (await listAdoptableBranches(dir)).map(b => b.name).sort()
    expect(names).toEqual(['feature-a', 'feature-b'])
  })
})

// Helper: give `dir` an origin remote (bare clone) so fetch works, and return the origin's working clone.
async function withOrigin(dir: string): Promise<{ originWork: string }> {
  const bare = mkdtempSync(join(tmpdir(), 'amp-bare-'))
  await simpleGit(dir).raw(['clone', '--bare', dir, bare])
  await simpleGit(dir).addRemote('origin', bare)
  // A separate working clone of origin to push new base commits from.
  const originWork = mkdtempSync(join(tmpdir(), 'amp-origin-'))
  await simpleGit(originWork).clone(bare, originWork)
  await simpleGit(originWork).addConfig('user.email', 't@t.com')
  await simpleGit(originWork).addConfig('user.name', 'T')
  return { originWork }
}

describe('updateFromLive', () => {
  it('merges new base commits into the draft (updated:true)', async () => {
    const dir = await tempRepo()
    const { originWork } = await withOrigin(dir)
    // draft branches from main, edits a different file
    await simpleGit(dir).checkoutLocalBranch('draft/x')
    writeFileSync(join(dir, 'draft-note.md'), 'draft work\n')
    await simpleGit(dir).add('-A'); await simpleGit(dir).commit('draft edit')
    // meanwhile main advances on origin with a NON-overlapping file
    writeFileSync(join(originWork, 'live.md'), 'live change\n')
    await simpleGit(originWork).add('-A'); await simpleGit(originWork).commit('live edit')
    await simpleGit(originWork).push('origin', 'main')

    const res = await updateFromLive(dir)
    expect(res).toEqual({ ok: true, updated: true })
    // the live file is now present on the draft
    expect(existsSync(join(dir, 'live.md'))).toBe(true)
  })

  it('reports updated:false when the draft is already current', async () => {
    const dir = await tempRepo()
    await withOrigin(dir)
    await simpleGit(dir).checkoutLocalBranch('draft/y')
    const res = await updateFromLive(dir)
    expect(res).toEqual({ ok: true, updated: false })
  })

  it('aborts on a real overlap, leaving the draft untouched (conflicted)', async () => {
    const dir = await tempRepo()
    const { originWork } = await withOrigin(dir)
    // draft edits readme.md line
    await simpleGit(dir).checkoutLocalBranch('draft/z')
    writeFileSync(join(dir, 'readme.md'), '# hi\n\nDRAFT VERSION\n')
    await simpleGit(dir).add('-A'); await simpleGit(dir).commit('draft readme')
    const draftContent = readFileSync(join(dir, 'readme.md'), 'utf8')
    // main advances with an overlapping edit to the SAME line
    writeFileSync(join(originWork, 'readme.md'), '# hi\n\nLIVE VERSION\n')
    await simpleGit(originWork).add('-A'); await simpleGit(originWork).commit('live readme')
    await simpleGit(originWork).push('origin', 'main')

    const res = await updateFromLive(dir)
    expect(res).toEqual({ ok: false, conflicted: true, files: ['readme.md'] })
    // draft is byte-identical to before, and the tree is clean (merge aborted)
    expect(readFileSync(join(dir, 'readme.md'), 'utf8')).toBe(draftContent)
    expect((await simpleGit(dir).status()).isClean()).toBe(true)
  })
})

describe('refreshMain', () => {
  it('fast-forwards local main from origin while on a draft branch', async () => {
    const dir = await tempRepo()
    const { originWork } = await withOrigin(dir)
    // on a draft branch
    await simpleGit(dir).checkoutLocalBranch('draft/x')
    // origin advances main
    writeFileSync(join(originWork, 'live.md'), 'live\n')
    await simpleGit(originWork).add('-A'); await simpleGit(originWork).commit('live edit')
    await simpleGit(originWork).push('origin', 'main')

    const res = await refreshMain(dir)
    expect(res).toEqual({ updated: true, reached: true })
    const localMain = (await simpleGit(dir).revparse(['main'])).trim()
    const originMain = (await simpleGit(dir).revparse(['origin/main'])).trim()
    expect(localMain).toBe(originMain)
    // still on the draft branch, untouched
    expect((await simpleGit(dir).status()).current).toBe('draft/x')
  })

  it('reports updated:false when already current', async () => {
    const dir = await tempRepo()
    await withOrigin(dir)
    const res = await refreshMain(dir)
    expect(res).toEqual({ updated: false, reached: true })
  })
})

describe('bringInAdded', () => {
  // A draft that was sent once, and that someone else then changed on GitHub.
  const changedElsewhere = async (file: string, text: string) => {
    const dir = await tempRepo()
    const { originWork } = await withOrigin(dir)
    const here = simpleGit(dir)
    await here.checkoutLocalBranch('draft/x')
    writeFileSync(join(dir, 'notes.md'), 'First\n')
    await here.add('-A'); await here.commit('notes'); await here.push('origin', 'draft/x')
    const there = simpleGit(originWork)
    await there.fetch(); await there.checkout('draft/x')
    writeFileSync(join(originWork, file), text)
    await there.add('-A'); await there.commit('added elsewhere'); await there.push('origin', 'draft/x')
    return { dir, here }
  }
  const saveNotes = async (dir: string, text: string) => {
    writeFileSync(join(dir, 'notes.md'), text)
    await simpleGit(dir).add('-A'); await simpleGit(dir).commit('mine')
  }

  it('brings in what was added elsewhere, so the draft can be sent', async () => {
    const { dir, here } = await changedElsewhere('guide.md', 'Guide\n')
    await saveNotes(dir, 'Mine\n')
    await expect(here.push('origin', 'draft/x')).rejects.toThrow()
    expect(await bringInAdded(dir, 'draft/x')).toEqual({ updated: true })
    expect(readFileSync(join(dir, 'guide.md'), 'utf-8')).toBe('Guide\n')
    expect(readFileSync(join(dir, 'notes.md'), 'utf-8')).toBe('Mine\n')
    await here.push('origin', 'draft/x')
    expect(await bringInAdded(dir, 'draft/x')).toEqual({ updated: false })
  })

  it('leaves the draft as it was when both changed the same part', async () => {
    const { dir, here } = await changedElsewhere('notes.md', 'Theirs\n')
    await saveNotes(dir, 'Mine\n')
    await expect(bringInAdded(dir, 'draft/x')).rejects.toThrow(ChangedElsewhereError)
    expect(readFileSync(join(dir, 'notes.md'), 'utf-8')).toBe('Mine\n')
    expect((await here.status()).isClean()).toBe(true)
  })

  it('has nothing to do for a draft that was never sent', async () => {
    const dir = await tempRepo()
    await withOrigin(dir)
    await simpleGit(dir).checkoutLocalBranch('draft/new')
    expect(await bringInAdded(dir, 'draft/new')).toEqual({ updated: false })
  })
})
