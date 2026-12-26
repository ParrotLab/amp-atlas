import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { execFileSync } from 'child_process'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { simpleGit } from 'simple-git'
import { createDraft } from '../draftFolders'
import { searchText } from '../searchText'
import { listDrafts, listPlanning, listProjects, listPublished } from '../work'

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

describe('a system’s plans', () => {
  const oven = 'work/baking/projects/new-oven'
  const options = () => ({ drafts: join(root, 'Drafts') })
  const plan = async () => {
    const { projects, mine } = await listPlanning(system)
    return { live: projects.find((p) => p.path === oven)!, mine: mine.projects.filter((p) => p.path === oven) }
  }
  const UPDATE = '# Updates\n\n## 2027-01-04\n\n**Status:** On track\n**What changed:** It’s here.\n'

  it('keeps the Live Version apart from what a person’s own drafts say, until they’re published', async () => {
    const { folder, branch } = await createDraft(system, 'Oven update', options())
    expect(await plan()).toMatchObject({ live: { from: { branch: null, folder: system } }, mine: [] })
    write(folder, `${oven}/updates.md`, UPDATE)
    expect(await plan()).toMatchObject({ live: { latest: null }, mine: [{ from: { branch, folder }, latest: { date: '2027-01-04', going: 'on-track' } }] })
    const second = await createDraft(system, 'Oven costs', options())
    write(second.folder, `${oven}/costs.md`, 'Too much')
    expect((await plan()).mine.map((p) => p.from.branch).sort()).toEqual([second.branch, branch].sort())
    rmSync(join(second.folder, `${oven}/costs.md`))

    // Published with all its changes in one, as GitHub does it. The draft is still on this computer.
    await save(folder, 'Say how it’s going', daysAgo(1))
    write(system, `${oven}/updates.md`, UPDATE)
    await save(system, 'Oven update (#5)', daysAgo(1))
    await simpleGit(system).push('origin', 'main')
    expect((await plan()).mine).toEqual([])
    write(system, `${oven}/updates.md`, UPDATE.replace('On track', 'Stuck'))
    await save(system, 'Oven update (#6)', daysAgo(0))
    await simpleGit(system).push('origin', 'main')
    expect(await plan()).toMatchObject({ live: { from: { branch: null }, latest: { going: 'stuck' } }, mine: [] })
  })

  it('finds breakthroughs, and the drafts that link themselves to a project', async () => {
    const { folder, branch } = await createDraft(system, 'Oven rota', options())
    write(folder, 'rota.md', 'Monday')
    write(folder, `${oven}/drafts/oven-rota.md`, `---\ndraft: ${branch}\ntitle: Oven rota\n---\n`)
    write(folder, 'work/breakthroughs/more-bread/breakthrough.md', '---\nstatus: Proposed\n---\n\n# Bake more bread\n')
    expect((await listPlanning(system)).breakthroughs).toMatchObject([{ id: 'more-bread', title: 'Bake more bread', phase: 'planned', from: { branch } }])
    const linked = { linkedDrafts: [{ branch, title: 'Oven rota' }] }
    expect(await plan()).toMatchObject({ live: { from: { branch: null }, ...linked }, mine: [{ from: { branch }, ...linked }] })
  })
})

describe('what’s going on in a system', () => {
  it('says what was published last, even when the files on this computer are behind', async () => {
    const other = join(root, 'other')
    await simpleGit(root).clone(join(root, 'github.git'), other)
    await simpleGit(other).addConfig('user.email', 'someone@example.com')
    await simpleGit(other).addConfig('user.name', 'Sam')
    write(other, 'work/baking/projects/new-oven/README.md', '# New oven\n\n**Owner:** Riley · **Status:** Done\n')
    await save(other, 'Finish the oven', daysAgo(0))
    await simpleGit(other).push('origin', 'main')
    // Looking at a review does this: Atlas knows what was published, but the files here don't change.
    await simpleGit(system).raw(['fetch', 'origin', 'main'])

    const oven = { path: 'work/baking/projects/new-oven', owner: 'Riley', state: 'done' }
    expect((await listProjects(system)).find((p) => p.path === oven.path)).toMatchObject(oven)
    expect((await listPlanning(system)).projects.find((p) => p.path === oven.path)).toMatchObject({ state: 'done' })
  })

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
