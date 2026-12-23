import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { dirname, join } from 'path'
import { simpleGit } from 'simple-git'
import { createDraft } from '../draftFolders'
import { makeDraftChecks, type DraftRules } from '../draftChecks'

const KEY = 'gh' + 'p_a1B2c3D4e5F6g7H8i9J0a1B2c3D4e5F6g7H8'
const JOB = 'jobs/count.yaml'
const PROJECT = 'work/baking/projects/ovens'
const rules: DraftRules = { people: [{ github: 'larkspur-morgan', name: 'Morgan Vale', role: 'manager', systems: 'all' }], needOwners: true, subSystems: [], standards: {} }
let root: string, system: string, draft: string, branch: string
let checks: ReturnType<typeof makeDraftChecks>
const write = (folder: string, file: string, text: string) => { mkdirSync(dirname(join(folder, file)), { recursive: true }); writeFileSync(join(folder, file), text) }
const save = async (file: string, text: string, folder = draft) => { write(folder, file, text); await simpleGit(folder).add('-A'); await simpleGit(folder).commit('save'); return (await simpleGit(folder).revparse(['HEAD'])).trim() }

beforeEach(async () => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'atlas-checks-')))
  const github = join(root, 'github.git')
  system = join(root, 'bakery_system')
  await simpleGit(root).raw(['init', '--bare', '-b', 'main', github])
  await simpleGit(root).clone(github, system)
  await simpleGit(system).addConfig('user.email', 'someone@example.com'); await simpleGit(system).addConfig('user.name', 'Casey')
  await save(`${PROJECT}/README.md`, '# Ovens\n', system)
  await save('README.md', 'One\n', system)
  await simpleGit(system).push('origin', 'main')
  ;({ folder: draft, branch } = await createDraft(system, 'Count', { drafts: join(root, 'Drafts') }))
  checks = makeDraftChecks({ rulesFor: async () => rules, planFor: async () => null, systemFor: async () => 'bakery', token: () => null })
})
afterEach(() => rmSync(root, { recursive: true, force: true }))

describe('checking a draft', () => {
  it('won’t send a new job without an owner and an approved project', async () => {
    await save(JOB, 'name: Count\n')
    await expect(checks.beforeSending(draft)).rejects.toThrow(`${JOB}: It needs an owner. It needs an approved project.`)
    await save(JOB, `name: Count\nowner: Morgan\nproject: ${PROJECT}\n`)
    await checks.beforeSending(draft)
  })

  it('doesn’t count a project that’s only in the draft', async () => {
    await save('work/baking/projects/new/README.md', '# New\n')
    await save(JOB, 'name: Count\nowner: Morgan\nproject: work/baking/projects/new\n')
    await expect(checks.beforeSending(draft)).rejects.toThrow('isn’t in the Live Version yet')
  })

  it('looks at a draft as it was sent, wherever it came from', async () => {
    const version = await save(JOB, 'name: Count\n')
    await save('guide.md', '[a](README.md) [b](nope.md)\n')
    await simpleGit(draft).raw(['push', 'origin', `${branch}:refs/pull/7/head`])
    await save('guide.md', 'Not sent\n')
    const { files, checks: said } = await checks.review(system, 7)
    expect(files.map((f) => f.path)).toEqual(['guide.md', JOB])
    expect(said.filter((c) => c.problems.length).map((c) => [c.about, c.blocks ?? false, c.problems[0].file])).toEqual([
      ['New agents and jobs have an owner and an approved project', true, JOB], ['Links lead somewhere', false, 'guide.md'],
    ])
    expect((await simpleGit(system).branch(['-a'])).all.some((b) => b.includes('reviews'))).toBe(false)
    await expect(checks.beforePublishing(system, 7, version)).rejects.toThrow('This can’t go live yet.')
  })

  it('gives Claude what changed, but never a key', async () => {
    await save('README.md', 'Two\n'); write(draft, 'new.md', 'New\n'); write(draft, 'photo.png', 'x')
    expect(await checks.changes(draft)).toEqual({ system: 'bakery', files: [{ path: 'new.md', before: null, after: 'New\n' }, { path: 'README.md', before: 'One\n', after: 'Two\n' }] })
    write(draft, 'new.md', KEY)
    expect(await checks.changes(draft)).toBeNull()
  })
})
