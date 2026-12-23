import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { simpleGit } from 'simple-git'
import { createDraft } from '../draftFolders'
import { addedLines, changedFiles, findInDraft, insideOf, makeSafeToSend } from '../submitCheck'

const KEY = 'gh' + 'p_a1B2c3D4e5F6g7H8i9J0a1B2c3D4e5F6g7H8'
let root: string, draft: string, branch: string, colleague: string
const write = (folder: string, file: string, text: string) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true })
  writeFileSync(join(folder, file), text)
}
const git = (folder = draft) => simpleGit(folder)
const save = async (file: string, text: string, folder = draft) => { write(folder, file, text); await git(folder).add('-A'); await git(folder).commit('save') }
const send = () => git().raw(['push', 'origin', branch, '--set-upstream'])
const tree = async () => (await git().revparse(['HEAD^{tree}'])).trim()
const history = () => git().raw(['log', '-p', 'HEAD', '--not', 'origin/main'])

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-submit-')))
  const github = join(root, 'github.git'), system = join(root, 'bakery_system')
  colleague = join(root, 'colleague')
  await simpleGit(root).raw(['init', '--bare', '-b', 'main', github])
  for (const folder of [colleague, system]) {
    await simpleGit(root).clone(github, folder)
    await git(folder).addConfig('user.email', 'someone@example.com')
    await git(folder).addConfig('user.name', 'Casey')
    if (folder === colleague) {
      await save('README.md', `One\nold ${KEY}\nTwo\n`, folder)
      await save('gone.md', 'Bye\n', folder)
      await git(folder).push('origin', 'main')
    }
  }
  ({ folder: draft, branch } = await createDraft(system, 'Menu', { drafts: join(root, 'Drafts') }))
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('looking over a draft before it’s sent', () => {
  it('lists every changed file, saved or not', async () => {
    await save('a é.md', 'New\n')
    write(draft, 'README.md', 'Changed\n')
    write(draft, 'not saved.md', 'Hi\n')
    rmSync(join(draft, 'gone.md'))
    expect(await changedFiles(draft)).toEqual(expect.arrayContaining([
      { path: 'a é.md', change: 'added' }, { path: 'gone.md', change: 'removed' }, { path: 'not saved.md', change: 'added' }, { path: 'README.md', change: 'changed' },
    ]))
  })

  it('finds keys in what was added, not in what was there', async () => {
    write(draft, 'README.md', `One\nold ${KEY}\nTwo\n++ ${KEY}\n`)
    write(draft, 'new é.md', `\n${KEY}\n`)
    expect((await findInDraft(draft)).map((t) => [t.file, t.line])).toEqual([['README.md', 4], ['new é.md', 2]])
  })

  it('isn’t fooled by text that looks like a comparison', () => {
    expect(addedLines('--- a/x.md\n+++ b/x.md\n@@ -0,0 +1,2 @@\n+++ b/other.md\n+two\n')).toEqual([
      { file: 'x.md', line: 1, text: '++ b/other.md' }, { file: 'x.md', line: 2, text: 'two' },
    ])
  })

  it('never reads outside the folder', () => {
    write(root, 'outside.md', 'x')
    expect(insideOf(draft).read('../../../outside.md')).toBeNull()
    expect(insideOf(draft).exists('README.md')).toBe(true)
  })
})

describe('sending a draft', () => {
  it('stops when a file has a key in it', async () => {
    await save('send.py', `x = 1\ntoken = "${KEY}"\n`)
    await expect(makeSafeToSend(draft, branch)).rejects.toThrow('a GitHub key on line 2 of send.py')
  })

  it('leaves the history alone when there’s nothing to hide', async () => {
    await save('a.md', 'One\n'); await save('a.md', 'Two\n')
    const before = await git().revparse(['HEAD'])
    await makeSafeToSend(draft, branch)
    expect(await git().revparse(['HEAD'])).toBe(before)
  })

  it('drops a key that was saved and taken out again, and nothing else', async () => {
    await save('a.md', KEY); await save('a.md', 'Clean\n')
    const before = await tree()
    await makeSafeToSend(draft, branch)
    expect(await tree()).toBe(before)
    expect(await history()).not.toContain(KEY)
    expect((await git().status()).isClean()).toBe(true)
  })

  it('does the same when part of the draft was already sent and published changes came in', async () => {
    await save('a.md', 'One\n'); await makeSafeToSend(draft, branch); await send()
    await save('live.md', 'Live\n', colleague); await git(colleague).push('origin', 'main')
    await git().fetch('origin', 'main'); await git().merge(['origin/main'])
    await save('a.md', KEY); await save('a.md', 'Two\n')
    const before = await tree()
    await makeSafeToSend(draft, branch)
    expect(await tree()).toBe(before)
    await send()
    expect(await history()).not.toContain(KEY)
    expect((await git().raw(['rev-list', '--count', 'HEAD..origin/main'])).trim()).toBe('0')
  })
})
