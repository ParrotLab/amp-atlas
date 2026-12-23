import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { simpleGit } from 'simple-git'
import { createDraft } from '../draftFolders'
import { searchText } from '../searchText'
import { listDrafts, listProjects, listPublished } from '../work'

let root: string, system: string
const write = (folder: string, file: string, text: string) => {
  mkdirSync(dirname(join(folder, file)), { recursive: true })
  writeFileSync(join(folder, file), text)
}
const save = async (folder: string, message: string, at: string) => {
  await simpleGit(folder).add('-A')
  // Committed through Git itself, because simple-git doesn't allow setting a date.
  execFileSync('git', ['commit', '-qm', message], { cwd: folder, env: { ...process.env, GIT_COMMITTER_DATE: at, GIT_AUTHOR_DATE: at } })
}
const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString()

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-work-')))
  system = join(root, 'bakery_system')
  const github = join(root, 'github.git')
  await simpleGit(root).raw(['init', '--bare', '-b', 'main', github])
  await simpleGit(root).clone(github, system)
  await simpleGit(system).addConfig('user.email', 'someone@example.com')
  await simpleGit(system).addConfig('user.name', 'Casey')
  write(system, 'work/baking/projects/new-oven/README.md', '# New oven\n\n**Owner:** Morgan (Baking) · **Status:** paused\n')
  write(system, 'work/baking/projects/new-oven/notes.md', 'Buy a thermometer')
  write(system, 'work/baking/projects/_archive/old/README.md', '# Old\n')
  await save(system, 'Plan the oven', daysAgo(40))
  write(system, 'work/projects/menu é.md', '---\nstatus: queued\n---\n')
  await save(system, 'Add the menu (#4)', daysAgo(3))
  await simpleGit(system).push('origin', 'main')
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('what’s going on in a system', () => {
  it('lists projects with who owns them and when they last changed', async () => {
    const found = await listProjects(system)
    expect(found.map((p) => [p.path, p.open, p.owner, p.state])).toEqual([
      ['work/baking/projects/new-oven', 'work/baking/projects/new-oven/README.md', 'Morgan', 'paused'],
      ['work/projects/menu é.md', 'work/projects/menu é.md', null, 'planned'],
    ])
    expect(found.map((p) => Math.round((Date.now() - Date.parse(p.changedAt!)) / 86_400_000))).toEqual([40, 3])
  })

  it('lists what was published lately, without GitHub’s numbers', async () => {
    expect((await listPublished(system)).map((p) => [p.title, p.by, p.files])).toEqual([['Add the menu', 'Casey', ['work/projects/menu é.md']]])
  })

  it('knows when a draft last changed, saved or not', async () => {
    const options = { drafts: join(root, 'Drafts') }
    await createDraft(system, 'Empty', options)
    const { folder } = await createDraft(system, 'Prices', options)
    write(folder, 'prices.md', 'One')
    await save(folder, 'save', daysAgo(9))
    const age = async () => (await listDrafts(system)).map((d) => [d.branch, d.files, d.changedAt && Math.round((Date.now() - Date.parse(d.changedAt)) / 86_400_000)])
    expect(await age()).toEqual([['draft/empty', [], null], ['draft/prices', ['prices.md'], 9]])

    write(folder, 'more.md', 'Two')
    const recent = new Date(Date.now() - 2 * 86_400_000)
    utimesSync(join(folder, 'more.md'), recent, recent)
    expect((await age())[1]).toEqual(['draft/prices', ['more.md', 'prices.md'], 2])
  })

  it('finds words inside documents, once for each file', async () => {
    write(system, 'a.md', `${'long '.repeat(40)}THERMOMETER here\nthermometer again\n`)
    const hits = await searchText(system, 'thermometer')
    expect(hits.map((h) => h.path)).toEqual(['a.md', 'work/baking/projects/new-oven/notes.md'])
    expect(hits[0].line).toMatch(/^….*THERMOMETER here$/)
    expect(await searchText(system, 'th')).toEqual([])
  })
})
