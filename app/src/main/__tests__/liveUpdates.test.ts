import { beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, statSync, symlinkSync, unlinkSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { simpleGit } from 'simple-git'
import { createDraft } from '../draftFolders'
import { refreshMain } from '../draftOps'
import { bringIn, ChangedAgainError, readClash, settleClash } from '../liveUpdates'

let root: string, system: string, colleague: string, draft: string
const read = (folder: string, file: string) => readFileSync(join(folder, file), 'utf-8')
const write = (folder: string, file: string, text: string | Buffer) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true })
  writeFileSync(join(folder, file), text)
}
const save = async (folder: string) => { await simpleGit(folder).add('-A'); await simpleGit(folder).commit('save') }
const publish = async (change: () => void) => {
  change()
  await save(colleague)
  await simpleGit(colleague).push('origin', 'main')
  await refreshMain(system)
}
const head = async () => (await simpleGit(draft).revparse(['HEAD'])).trim()
const clean = async () => (await simpleGit(draft).status()).isClean()

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-updates-')))
  const github = join(root, 'github.git')
  system = join(root, 'bakery_system'); colleague = join(root, 'colleague')
  await simpleGit(root).raw(['init', '--bare', '-b', 'main', github])
  for (const [folder, name] of [[colleague, 'Casey'], [system, 'Sam']]) {
    await simpleGit(root).clone(github, folder)
    await simpleGit(folder).addConfig('user.email', 'someone@example.com')
    await simpleGit(folder).addConfig('user.name', name)
    if (folder === colleague) {
      write(folder, 'welcome é.md', 'Hello\n\nFirst part\n\nMiddle\n\nLast part\n')
      write(folder, 'logo.png', Buffer.from([0, 1, 2]))
      await save(folder)
      await simpleGit(folder).push('origin', 'main')
    }
  }
  draft = (await createDraft(system, 'Menu', { drafts: join(root, 'Drafts') })).folder
})
const FILE = 'welcome é.md'
const text = (first: string, last = 'Last part') => `Hello\n\n${first}\n\nMiddle\n\n${last}\n`

describe('bringing published changes into a draft', () => {
  it('has nothing to do when nothing was published', async () => {
    expect(await bringIn(draft, true)).toEqual({ state: 'current' })
  })

  it('combines changes to different parts, and says who made them', async () => {
    write(draft, FILE, text('Mine'))
    await save(draft)
    await publish(() => write(colleague, FILE, text('First part', 'Theirs')))
    expect(await bringIn(draft, true)).toEqual({ state: 'updated', by: ['Casey'] })
    expect(read(draft, FILE)).toBe(text('Mine', 'Theirs'))
    expect(await clean()).toBe(true)
  })

  it('keeps unsaved edits in other files', async () => {
    write(draft, 'notes.md', 'not saved\n')
    await publish(() => write(colleague, 'new.md', 'new\n'))
    expect((await bringIn(draft, true)).state).toBe('updated')
    expect(read(draft, 'notes.md')).toBe('not saved\n')
    expect(read(draft, 'new.md')).toBe('new\n')
  })

  it.each([
    ['an edited file', FILE, FILE],
    ['a new file with the same name', 'ideas/new.md', 'ideas/new.md'],
  ])('waits for a save when it would touch %s', async (_name, mine, theirs) => {
    write(draft, mine, text('Not saved'))
    await publish(() => write(colleague, theirs, text('First part', 'Theirs')))
    expect(await bringIn(draft, true)).toEqual({ state: 'unsaved' })
    expect(read(draft, mine)).toBe(text('Not saved'))
  })

  it('leaves a draft alone while it is in review', async () => {
    write(draft, 'mine.md', 'mine\n')
    await save(draft)
    await publish(() => write(colleague, 'new.md', 'new\n'))
    const before = await head()
    expect(await bringIn(draft, false)).toEqual({ state: 'current' })
    expect(await head()).toBe(before)
  })
})

describe('when both changed the same part', () => {
  beforeEach(async () => {
    write(draft, FILE, text('Mine'))
    await save(draft)
    await publish(() => write(colleague, FILE, text('Theirs', 'Also theirs')))
  })

  it('reports it without touching the draft', async () => {
    const before = await head()
    expect(await bringIn(draft, true)).toEqual({ state: 'clash', by: ['Casey'], files: [FILE] })
    expect(await head()).toBe(before)
    expect(read(draft, FILE)).toBe(text('Mine'))
    expect(await clean()).toBe(true)
  })

  it('gives the three versions, and finishes with the chosen text', async () => {
    const clash = await readClash(draft)
    expect(clash.files).toMatchObject([{ path: FILE, isText: true, before: text('First part'), yours: text('Mine'), published: text('Theirs', 'Also theirs'), publishedBy: 'Casey' }])
    await settleClash(draft, clash, [{ path: FILE, text: text('Both', 'Also theirs') }])
    expect(read(draft, FILE)).toBe(text('Both', 'Also theirs'))
    expect(await clean()).toBe(true)
    expect(await bringIn(draft, true)).toEqual({ state: 'current' })
  })

  it.each([['yours', text('Mine')], ['published', text('Theirs', 'Also theirs')]] as const)('can keep a whole file: %s', async (keep, expected) => {
    await settleClash(draft, await readClash(draft), [{ path: FILE, keep }])
    expect(read(draft, FILE)).toBe(expected)
  })

  it('refuses a choice made on something older', async () => {
    const clash = await readClash(draft)
    await publish(() => write(colleague, FILE, text('Theirs again')))
    await expect(settleClash(draft, clash, [{ path: FILE, keep: 'yours' }])).rejects.toThrow(ChangedAgainError)
    write(draft, FILE, 'typed since\n')
    await expect(settleClash(draft, await readClash(draft), [{ path: FILE, keep: 'yours' }])).rejects.toThrow(ChangedAgainError)
    expect(read(draft, FILE)).toBe('typed since\n')
  })

  it('refuses files that didn’t clash', async () => {
    const clash = await readClash(draft)
    await expect(settleClash(draft, clash, [{ path: '../../outside.md', text: 'x' }])).rejects.toThrow()
    expect(existsSync(join(root, 'outside.md'))).toBe(false)
    expect(await clean()).toBe(true)
  })
})

it('offers a deleted file as gone, and can delete or keep it', async () => {
  write(draft, FILE, text('Mine'))
  await save(draft)
  await publish(() => rmSync(join(colleague, FILE)))
  const clash = await readClash(draft)
  expect(clash.files[0]).toMatchObject({ published: null, yours: text('Mine') })
  await settleClash(draft, clash, [{ path: FILE, keep: 'published' }])
  expect(existsSync(join(draft, FILE))).toBe(false)
  expect(await clean()).toBe(true)
})

it('takes pictures whole', async () => {
  write(draft, 'logo.png', Buffer.from([0, 9, 9]))
  await save(draft)
  await publish(() => write(colleague, 'logo.png', Buffer.from([0, 7, 255])))
  const clash = await readClash(draft)
  expect(clash.files[0]).toMatchObject({ isText: false, published: '', yours: '' })
  await settleClash(draft, clash, [{ path: 'logo.png', keep: 'published' }])
  expect([...readFileSync(join(draft, 'logo.png'))]).toEqual([0, 7, 255])
})

it('never writes through a link that leads outside the draft', async () => {
  const outside = join(root, 'outside.md')
  writeFileSync(outside, 'private\n')
  unlinkSync(join(draft, FILE))
  symlinkSync(outside, join(draft, FILE))
  await save(draft)
  await publish(() => write(colleague, FILE, text('Theirs')))
  const clash = await readClash(draft)
  await settleClash(draft, clash, clash.files.map(f => ({ path: f.path, text: 'typed\n' })))
  expect(readFileSync(outside, 'utf-8')).toBe('private\n')
  expect(statSync(outside).isFile()).toBe(true)
})

describe('the “last-updated” date', () => {
  const dated = (date: string, first: string, last: string) => `---\nlast-updated: ${date}\n---\n${text(first, last)}`
  beforeEach(async () => {
    await publish(() => { write(colleague, 'dated.md', dated('2026-10-01 (Sam)', 'First part', 'Last part')); write(colleague, FILE, text('Start')) })
    await bringIn(draft, true)
    write(draft, 'dated.md', dated('2026-10-05 (Sam)', 'Mine', 'Last part'))
  })

  it('is never something to choose', async () => {
    await save(draft)
    await publish(() => write(colleague, 'dated.md', dated('2026-10-04 (Casey)', 'First part', 'Theirs')))
    expect(await bringIn(draft, true)).toEqual({ state: 'updated', by: ['Casey'] })
    expect(read(draft, 'dated.md')).toBe(dated('2026-10-05 (Sam)', 'Mine', 'Theirs'))
    expect(await clean()).toBe(true)
    expect(await bringIn(draft, true)).toEqual({ state: 'current' })
  })

  it('is settled along with a real clash', async () => {
    write(draft, FILE, text('Mine'))
    await save(draft)
    await publish(() => { write(colleague, 'dated.md', dated('2026-10-04 (Casey)', 'First part', 'Theirs')); write(colleague, FILE, text('Theirs')) })
    expect(await bringIn(draft, true)).toMatchObject({ state: 'clash', files: [FILE] })
    const clash = await readClash(draft)
    await settleClash(draft, clash, [{ path: FILE, keep: 'yours' }])
    expect(read(draft, FILE)).toBe(text('Mine'))
    expect(read(draft, 'dated.md')).toBe(dated('2026-10-05 (Sam)', 'Mine', 'Theirs'))
  })
})
