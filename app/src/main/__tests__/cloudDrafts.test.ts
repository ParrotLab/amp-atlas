import { beforeEach, describe, expect, it } from 'vitest'
import { existsSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { simpleGit } from 'simple-git'
import { findCloudWork } from '../cloudDrafts'
import { deletePublishedDraft, listDraftFolders } from '../draftFolders'

// A made-up company's system: a GitHub copy, this computer's copy, and the one Claude has in the cloud.
const ID = 'abc123abc123'
const BRANCH = 'claude/opening-hours-x1'
let system: string, cloud: string, options: { drafts: string }
const read = (folder: string, file: string) => readFileSync(join(folder, file), 'utf-8')
const save = async (folder: string, file: string, text: string, message: string) => {
  writeFileSync(join(folder, file), text)
  await simpleGit(folder).add('-A')
  await simpleGit(folder).commit(message)
}
const claudePushes = async (text: string, id = ID, file = 'README.md') => {
  await save(cloud, file, text, `Change the hours\n\nAtlas-Draft: ${id}\nCo-Authored-By: Claude <claude@example.com>`)
  await simpleGit(cloud).push('origin', 'HEAD')
}

beforeEach(async () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-cloud-')))
  const github = join(root, 'github.git')
  system = join(root, 'demo_system'); cloud = join(root, 'cloud'); options = { drafts: join(root, 'Drafts') }
  await simpleGit(root).raw(['init', '--bare', '-b', 'main', github])
  for (const folder of [cloud, system]) {
    await simpleGit(root).clone(github, folder)
    await simpleGit(folder).addConfig('user.email', 'sam@example.com')
    await simpleGit(folder).addConfig('user.name', 'Sam')
    if (folder === cloud) { await save(folder, 'README.md', 'Open at 9\n', 'start'); await simpleGit(folder).push('origin', 'main') }
  }
  await simpleGit(cloud).checkoutLocalBranch(BRANCH)
})

describe('work Claude does in the cloud', () => {
  it('becomes a draft, whatever Claude called its branch', async () => {
    expect(await findCloudWork(system, [{ id: ID }], options)).toEqual([])
    await claudePushes('Open at 8\n')
    const [found] = await findCloudWork(system, [{ id: ID }, { id: 'someoneelses' }], options)
    expect(found).toMatchObject({ id: ID, branch: BRANCH })
    expect(read(found.folder, 'README.md')).toBe('Open at 8\n')
    expect(read(system, 'README.md')).toBe('Open at 9\n')
  })

  it('brings in what Claude adds later, together with what the person saved', async () => {
    await claudePushes('Open at 8\n')
    const [{ folder }] = await findCloudWork(system, [{ id: ID }], options)
    await save(folder, 'mine.md', 'Mine\n', 'mine')
    await claudePushes('Open at 7\n')
    await findCloudWork(system, [{ id: ID, branch: BRANCH }], options)
    expect([read(folder, 'README.md'), read(folder, 'mine.md')]).toEqual(['Open at 7\n', 'Mine\n'])
  })

  it('never touches unsaved changes, or a part the person changed too', async () => {
    await claudePushes('Open at 8\n')
    const [{ folder }] = await findCloudWork(system, [{ id: ID }], options)
    const again = () => findCloudWork(system, [{ id: ID, branch: BRANCH }], options)
    writeFileSync(join(folder, 'README.md'), 'Open at 10\n')
    await claudePushes('Open at 7\n')
    await again()
    expect(read(folder, 'README.md')).toBe('Open at 10\n')
    await save(folder, 'README.md', 'Open at 10\n', 'mine')
    await again()
    expect(read(folder, 'README.md')).toBe('Open at 10\n')
    expect((await simpleGit(folder).status()).isClean()).toBe(true)
  })

  it('doesn’t bring back a draft the person deleted, or find work that’s already published', async () => {
    await claudePushes('Open at 8\n')
    const [{ folder }] = await findCloudWork(system, [{ id: ID }], options)
    await deletePublishedDraft(system, BRANCH, options)
    expect(await findCloudWork(system, [{ id: ID, branch: BRANCH }], options)).toEqual([])
    expect([existsSync(folder), await listDraftFolders(system)]).toEqual([false, []])
    await simpleGit(cloud).push('origin', 'HEAD:main')
    expect(await findCloudWork(system, [{ id: ID }], options)).toEqual([])
  })
})
