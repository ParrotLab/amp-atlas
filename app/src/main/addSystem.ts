import { listFiles } from './fsops'
import { PlainError, settingsRefused } from './plainError'
import { folderFor, isCopyOf, keepCopy, type CopyOptions } from './systemCopies'
import { idForRepo, systemFile, type NewSystem, type RepoChoice, type RepoLook } from '../shared/company/newSystem'
import { readCompany, type Files } from '../shared/company/readCompany'
import type { Company } from '../shared/company/schema'
import { checkSystem } from '../shared/system/checkSystem'
import { loadSystem } from '../shared/system/loadSystem'

export interface AddSystemDeps {
  /** The company and its settings repo. Throws unless the person is one of its admins. */
  admin: () => Promise<{ repo: string; company: Company }>
  /** The settings files as they are on GitHub now. */
  settings: (repo: string) => Promise<Files>
  get: (path: string) => Promise<unknown>
  put: (path: string, body: object) => Promise<unknown>
  copy: () => CopyOptions
}

interface RepoInfo { full_name: string; private: boolean; archived: boolean; pushed_at: string | null }

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

/** Adding a repo to the company's systems, so everyone who should have it gets it. */
export function makeAddSystem(deps: AddSystemDeps) {
  let offered: string[] = []
  let looked: RepoLook | null = null

  /** Repos in the company's GitHub account that aren't systems yet, newest change first. */
  const repos = async (): Promise<RepoChoice[]> => {
    const { repo: settings, company } = await deps.admin()
    const owner = settings.split('/')[0]
    const used = [settings, ...company.systems.map((s) => s.repo)]
    const choices: RepoChoice[] = []
    for (let page = 1; ; page++) {
      const list = await deps.get(`/user/repos?sort=pushed&per_page=100&page=${page}`) as RepoInfo[] | null
      for (const r of list ?? []) {
        if (r.archived || !same(r.full_name.split('/')[0], owner) || used.some((u) => same(u, r.full_name))) continue
        choices.push({ repo: r.full_name, private: r.private, updatedAt: r.pushed_at })
      }
      if (!list || list.length < 100) break
    }
    offered = choices.map((c) => c.repo)
    return choices
  }

  /** Download a repo that was just offered and say what's in it. Nothing changes for anyone yet. */
  const look = async (repo: string): Promise<RepoLook> => {
    const { company } = await deps.admin()
    if (!offered.includes(repo)) throw new PlainError('That repo can’t be added. Pick one from the list.')
    const copy = deps.copy()
    const folder = await keepCopy(repo, copy)
    if (!await isCopyOf(folder, repo, copy.urlOf)) throw new PlainError('This repo is empty. Add a README to it on GitHub, then try again.')
    const system = loadSystem(folder)
    const others = company.systems.map((s) => ({ name: s.name, system: loadSystem(folderFor(copy.home, s.repo), s) }))
    looked = {
      repo,
      subSystems: system.subSystems.map(({ id, name }) => ({ id, name })),
      playbooks: system.playbooks.filter((p) => p.kind === 'playbook').length,
      sops: system.playbooks.filter((p) => p.kind === 'sop').length,
      agents: system.agents.map((a) => a.name),
      checks: checkSystem(system, await listFiles(folder), others),
      managers: company.people.filter((p) => p.role !== 'user').map((p) => ({ login: p.github, name: p.name, sees: p.systems === 'all' })),
      seenBy: company.people.filter((p) => p.systems === 'all').map((p) => p.name),
      taken: company.systems.map((s) => s.color.toLowerCase()),
    }
    return looked
  }

  /** Save the system in the company's settings, after checking that they still make sense with it. */
  const add = async (wanted: NewSystem): Promise<{ id: string }> => {
    const { repo: settings } = await deps.admin()
    if (looked?.repo !== wanted.repo) throw new PlainError('Atlas needs to look at that repo first. Go back and pick it again.')
    const files = await deps.settings(settings)
    const taken = Object.keys(files).flatMap((f) => /^config\/systems\/(.+)\.ya?ml$/.exec(f)?.[1] ?? [])
    const id = idForRepo(wanted.repo, taken)
    const path = `config/systems/${id}.yaml`
    const content = systemFile(wanted, looked.subSystems)
    const wrong = readCompany({ ...files, [path]: content }).problems.find((p) => p.level === 'error')
    if (wrong) {
      throw new PlainError(wrong.file === path ? wrong.message : `Your company’s settings need a fix first. ${wrong.file}: ${wrong.message}`)
    }
    // Without the old file's fingerprint GitHub refuses to replace one, so this can only ever add.
    await deps.put(`/repos/${settings}/contents/${path}`, {
      message: `feat: add ${wanted.name.trim()}`,
      content: Buffer.from(content, 'utf-8').toString('base64'),
    }).catch((error: unknown) => { throw settingsRefused(error, settings) ?? error })
    return { id }
  }

  return { repos, look, add }
}
