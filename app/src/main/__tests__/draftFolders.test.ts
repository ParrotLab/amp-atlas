import { beforeEach, describe, expect, it, vi } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { simpleGit } from 'simple-git'
import {
  createDraft, deletePublishedDraft, listDraftFolders, moveChangesToDraft, openDraft, openLive, putDraftAway, UnsavedDraftError,
} from '../draftFolders'
import { clearStaleIndexLock } from '../gitLock'
import { updateFromLive } from '../draftOps'
import { hasUnpublishedWork } from '../resync'

// A made-up company's system: a GitHub copy, this computer's copy, and a colleague's copy.
let root: string, system: string, colleague: string, drafts: string
const read = (folder: string, file: string) => readFileSync(join(folder, file), 'utf-8')
const write = (folder: string, file: string, text: string) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true })
  writeFileSync(join(folder, file), text)
}
const branchOf = async (folder: string) => (await simpleGit(folder).status()).current
const save = async (folder: string) => { await simpleGit(folder).add('-A'); await simpleGit(folder).commit('save') }

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-drafts-')))
  const github = join(root, 'github.git')
  system = join(root, 'bakery_system'); colleague = join(root, 'colleague'); drafts = join(root, 'Drafts')
  await simpleGit(root).raw(['init', '--bare', '-b', 'main', github])
  for (const folder of [colleague, system]) {
    await simpleGit(root).clone(github, folder)
    await simpleGit(folder).addConfig('user.email', 'sam@example.com')
    await simpleGit(folder).addConfig('user.name', 'Sam')
    if (folder === colleague) {
      write(folder, 'README.md', 'Larkspur Bakery\n')
      write(folder, '.gitignore', 'notes.local\n')
      await save(folder)
      await simpleGit(folder).push('origin', 'main')
    }
  }
})

const publishLive = async (text: string) => {
  write(colleague, 'README.md', text)
  await save(colleague)
  await simpleGit(colleague).push('origin', 'main')
}

describe('starting a draft', () => {
  it('uses the newest Live Version and leaves the system’s own folder alone', async () => {
    await publishLive('Newer\n')
    const draft = await createDraft(system, 'Spring Menu', { drafts })
    expect(draft).toEqual({ branch: 'draft/spring-menu', folder: join(drafts, 'bakery_system', 'spring-menu'), pulled: true })
    expect(read(draft.folder, 'README.md')).toBe('Newer\n')
    expect(await branchOf(system)).toBe('main')
    expect(read(system, 'README.md')).toBe('Newer\n')
  })

  it('keeps two drafts apart, even with the same name', async () => {
    const one = await createDraft(system, 'Menu', { drafts })
    const two = await createDraft(system, 'Menu', { drafts })
    expect(two.branch).toBe('draft/menu-2')
    write(one.folder, 'README.md', 'one\n')
    expect(read(two.folder, 'README.md')).toBe('Larkspur Bakery\n')
    expect((await listDraftFolders(system)).map(d => d.branch).sort()).toEqual(['draft/menu', 'draft/menu-2'])
  })

  it('still works offline, and says it may be out of date', async () => {
    renameSync(join(root, 'github.git'), join(root, 'gone.git'))
    expect((await createDraft(system, 'Offline', { drafts })).pulled).toBe(false)
  })

  it('leaves changes made to the Live Version by hand where they are', async () => {
    write(system, 'README.md', 'by hand\n')
    const draft = await createDraft(system, 'Menu', { drafts })
    expect(read(system, 'README.md')).toBe('by hand\n')
    expect(read(draft.folder, 'README.md')).toBe('Larkspur Bakery\n')
  })

  it('lets the Live Version update while a draft is open, and the draft take the update in', async () => {
    const draft = await createDraft(system, 'Menu', { drafts })
    write(draft.folder, 'menu.md', 'buns\n')
    await save(draft.folder)
    await publishLive('Newer\n')
    expect(await updateFromLive(draft.folder)).toEqual({ ok: true, updated: true })
    expect(read(draft.folder, 'README.md')).toBe('Newer\n')
    expect(read(draft.folder, 'menu.md')).toBe('buns\n')
  })
})

describe('opening a draft', () => {
  it('goes back to the folder it already has', async () => {
    const draft = await createDraft(system, 'Menu', { drafts })
    expect(await openDraft(system, draft.branch, { drafts })).toBe(draft.folder)
  })

  it('makes a new folder when the old one was deleted by hand', async () => {
    const draft = await createDraft(system, 'Menu', { drafts })
    write(draft.folder, 'menu.md', 'buns\n')
    await save(draft.folder)
    rmSync(draft.folder, { recursive: true })
    expect(await listDraftFolders(system)).toEqual([])
    expect(read(await openDraft(system, draft.branch, { drafts }), 'menu.md')).toBe('buns\n')
  })

  it('downloads a colleague’s draft that this computer has never seen', async () => {
    await simpleGit(colleague).checkoutLocalBranch('draft/pricing')
    write(colleague, 'prices.md', '3.50\n')
    await save(colleague)
    await simpleGit(colleague).push('origin', 'draft/pricing')
    expect(read(await openDraft(system, 'draft/pricing', { drafts }), 'prices.md')).toBe('3.50\n')
  })
})

describe('a draft from before, open in the system’s own folder', () => {
  beforeEach(async () => {
    await simpleGit(system).checkoutLocalBranch('draft/old')
    write(system, 'saved.md', 'saved\n')
    await save(system)
  })

  it('stays where it is until the person leaves it', async () => {
    expect(await openDraft(system, 'draft/old', { drafts })).toBe(system)
  })

  it('moves out with every kind of unsaved change', async () => {
    write(system, 'README.md', 'edited\n')
    write(system, 'new folder/new.md', 'new\n')
    rmSync(join(system, 'saved.md'))
    await openLive(system, { drafts })
    expect(await branchOf(system)).toBe('main')
    expect((await simpleGit(system).status()).isClean()).toBe(true)
    const folder = await openDraft(system, 'draft/old', { drafts })
    expect(folder).toBe(join(drafts, 'bakery_system', 'old'))
    expect(read(folder, 'README.md')).toBe('edited\n')
    expect(read(folder, 'new folder/new.md')).toBe('new\n')
    expect(existsSync(join(folder, 'saved.md'))).toBe(false)
    expect((await simpleGit(system).stashList()).total).toBe(0)
  })

  it('leaves someone’s own set-aside changes alone', async () => {
    write(system, 'README.md', 'set aside earlier\n')
    await simpleGit(system).stash()
    write(system, 'README.md', 'edited\n')
    await openLive(system, { drafts })
    expect((await simpleGit(system).stashList()).total).toBe(1)
  })

  it('puts everything back when the move fails', async () => {
    write(system, 'README.md', 'edited\n')
    write(system, 'new.md', 'new\n')
    mkdirSync(drafts)
    writeFileSync(join(drafts, 'bakery_system'), 'a file is in the way')
    await expect(openLive(system, { drafts })).rejects.toThrow()
    // And when it fails halfway, after the changes were set aside: another folder already holds main.
    rmSync(join(drafts, 'bakery_system'))
    await simpleGit(system).raw(['worktree', 'add', join(root, 'elsewhere'), 'main'])
    await expect(openLive(system, { drafts })).rejects.toThrow()
    expect(await branchOf(system)).toBe('draft/old')
    expect(read(system, 'README.md')).toBe('edited\n')
    expect(read(system, 'new.md')).toBe('new\n')
    expect((await simpleGit(system).stashList()).total).toBe(0)
  })

  it('moves out even when Claude keeps folders of its own inside the system', async () => {
    const claude = join(system, '.claude', 'worktrees', 'idea')
    await simpleGit(system).raw(['worktree', 'add', '-b', 'claude/idea', claude])
    write(claude, 'idea.md', 'idea\n')
    write(system, 'README.md', 'edited\n')
    await openLive(system, { drafts })
    expect(read(claude, 'idea.md')).toBe('idea\n')
    expect(await branchOf(claude)).toBe('claude/idea')
    expect(read(await openDraft(system, 'draft/old', { drafts }), 'README.md')).toBe('edited\n')
  })
})

it('turns changes made on the Live Version into a draft', async () => {
  write(system, 'README.md', 'edited\n')
  write(system, 'new.md', 'new\n')
  const draft = await moveChangesToDraft(system, 'Rescue', { drafts })
  expect(read(draft.folder, 'README.md')).toBe('edited\n')
  expect(read(draft.folder, 'new.md')).toBe('new\n')
  expect(read(system, 'README.md')).toBe('Larkspur Bakery\n')
  expect(await branchOf(system)).toBe('main')
})

describe('cleaning up', () => {
  const trash = vi.fn(async (folder: string) => { renameSync(folder, join(root, 'trashed')) })
  const options = () => ({ drafts, trash })
  beforeEach(() => { trash.mockClear() })
  const sent = async () => {
    const draft = await createDraft(system, 'Menu', { drafts })
    write(draft.folder, 'menu.md', 'buns\n')
    await save(draft.folder)
    await simpleGit(draft.folder).push('origin', draft.branch, ['--set-upstream'])
    return draft
  }
  const branches = async () => (await simpleGit(system).branchLocal()).all

  it('removes a published draft and its folder', async () => {
    const draft = await sent()
    expect(await deletePublishedDraft(system, draft.branch, options())).toBe(true)
    expect(existsSync(draft.folder)).toBe(false)
    expect(await branches()).toEqual(['main'])
    expect(trash).not.toHaveBeenCalled()
  })

  it('keeps everything when there are unsaved changes', async () => {
    const draft = await sent()
    write(draft.folder, 'menu.md', 'more buns\n')
    await expect(deletePublishedDraft(system, draft.branch, options())).rejects.toThrow(UnsavedDraftError)
    expect(read(draft.folder, 'menu.md')).toBe('more buns\n')
  })

  it('keeps saved changes that never reached GitHub', async () => {
    const draft = await sent()
    write(draft.folder, 'menu.md', 'more buns\n')
    await save(draft.folder)
    await deletePublishedDraft(system, draft.branch, options())
    expect(existsSync(draft.folder)).toBe(false)
    expect(await branches()).toContain(draft.branch)
  })

  it('moves the folder to the trash when it holds files Git doesn’t keep', async () => {
    const draft = await sent()
    write(draft.folder, 'notes.local', 'mine\n')
    await deletePublishedDraft(system, draft.branch, options())
    expect(read(join(root, 'trashed'), 'notes.local')).toBe('mine\n')
    expect(await branches()).toEqual(['main'])
  })

  it('leaves a folder that Claude made', async () => {
    const folder = join(root, 'claude-folder')
    await simpleGit(system).raw(['worktree', 'add', '-b', 'claude/idea', folder])
    expect(await openDraft(system, 'claude/idea', { drafts })).toBe(folder)
    expect(await deletePublishedDraft(system, 'claude/idea', options())).toBe(true)
    await putDraftAway(system, 'claude/idea', options())
    expect(existsSync(folder)).toBe(true)
  })

  it('says nothing was done for a draft without its own folder', async () => {
    await simpleGit(system).branch(['draft/plain'])
    expect(await deletePublishedDraft(system, 'draft/plain', options())).toBe(false)
  })

  it('saves a draft before putting it away, so it can come back', async () => {
    const draft = await createDraft(system, 'Menu', { drafts })
    write(draft.folder, 'menu.md', 'buns\n')
    await putDraftAway(system, draft.branch, options())
    expect(existsSync(draft.folder)).toBe(false)
    expect(read(await openDraft(system, draft.branch, { drafts }), 'menu.md')).toBe('buns\n')
  })
})

it('clears a leftover lock in a draft’s own folder', async () => {
  const draft = await createDraft(system, 'Menu', { drafts })
  const lock = (await simpleGit(draft.folder).raw(['rev-parse', '--path-format=absolute', '--git-path', 'index.lock'])).trim()
  writeFileSync(lock, '')
  expect(await clearStaleIndexLock(draft.folder, Date.now() + 60_000)).toBe(true)
  expect(existsSync(lock)).toBe(false)
})

it('doesn’t count an unchanged draft in its own folder as unpublished work', async () => {
  await createDraft(system, 'Menu', { drafts })
  expect(await hasUnpublishedWork(system)).toBe(false)
})
