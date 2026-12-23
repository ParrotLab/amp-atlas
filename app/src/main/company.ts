import { lstatSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { join } from 'path'
import { loadCompany } from '../shared/company/loadCompany'
import { metricsFor, type SystemMetrics } from '../shared/metrics'
import { aboutSystem, iconsOf, teamFor, type CompanyTeam, type SystemAbout } from '../shared/company/about'
import { membershipOf, type CompanyStatus, type Membership, type SyncProgress } from '../shared/company/membership'
import { findPerson, readCompany, type Files } from '../shared/company/readCompany'
import type { Company, SystemConfig } from '../shared/company/schema'
import { planReview, type ReviewPlan } from '../shared/company/review'
import { loadSystem } from '../shared/system/loadSystem'
import type { DraftRules } from './draftChecks'
import { STANDARDS, type Standards } from '../shared/company/standards'
import { explainFailure, folderFor, isCopyOf, isFrom, keepCopy } from './systemCopies'
import { logError, logInfo } from './logger'
import { PlainError } from './plainError'

/** Every company keeps its settings in a private repo with this name. */
export const SETTINGS_REPO = 'company_system'

export interface CompanyDeps {
  /** Atlas's own folder on this computer, where systems are kept. */
  home: string
  /** Where Atlas remembers which company was joined. */
  dataDir: string
  token: () => string | null
  login: () => Promise<string | null>
  /** GET from GitHub. Resolves to null when there is nothing there. */
  get: (path: string) => Promise<unknown>
  allowFolder: (folder: string) => void
  /** The real folder when the person has already added it to Atlas. */
  addedFolder: (folder: string) => string | null
  urlOf?: (repo: string) => string
}

export type SyncResult = { ok: true; membership: Membership } | { ok: false; reason: 'removed' | 'not-joined' | 'failed' }

interface Joined { repo: string; login: string }
interface RepoInfo { full_name: string; name: string; private: boolean; archived: boolean }
interface FileInfo { name: string; type: string; path: string }

const same = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase()

export function makeCompanyService(deps: CompanyDeps) {
  const joinedFile = join(deps.dataDir, 'company.json')
  const lastGoodFile = join(deps.dataDir, 'company-settings.json')
  let found: Membership[] = []
  let running: Promise<SyncResult> | null = null

  const readJoined = (): Joined | null => {
    try {
      const saved = JSON.parse(readFileSync(joinedFile, 'utf-8')) as Joined
      return typeof saved.repo === 'string' && typeof saved.login === 'string' ? saved : null
    } catch { return null }
  }

  /** The membership from the settings on this computer, without asking GitHub. */
  const localMembership = ({ repo, login }: Joined): Membership | null => {
    const { company } = loadCompany(folderFor(deps.home, repo), lastGoodFile)
    return company && membershipOf(company, repo, login)
  }

  const fetchSettings = async (repo: string): Promise<Files> => {
    const files: Files = {}
    await Promise.all(['config', 'config/systems'].map(async (folder) => {
      const entries = await deps.get(`/repos/${repo}/contents/${folder}`) as FileInfo[] | null
      await Promise.all((Array.isArray(entries) ? entries : []).filter((e) => e.type === 'file' && /\.ya?ml$/.test(e.name)).map(async (e) => {
        const file = await deps.get(`/repos/${repo}/contents/${folder}/${encodeURIComponent(e.name)}`) as { content?: string } | null
        files[`${folder}/${e.name}`] = Buffer.from(file?.content ?? '', 'base64').toString('utf-8')
      }))
    }))
    return files
  }

  const settingsRepos = async (): Promise<string[]> => {
    const repos: string[] = []
    for (let page = 1; ; page++) {
      const list = await deps.get(`/user/repos?per_page=100&page=${page}`) as RepoInfo[] | null
      // A public repo with this name isn't a company's, and anyone could have made it.
      for (const r of list ?? []) if (r.name === SETTINGS_REPO && r.private && !r.archived) repos.push(r.full_name)
      if (!list || list.length < 100) return repos
    }
  }

  /** Look on GitHub for companies that have this person in their people list. */
  const find = async (login: string): Promise<CompanyStatus> => {
    const repos = await settingsRepos()
    const memberships: Membership[] = []
    let broken: CompanyStatus | null = null
    for (const repo of repos) {
      const { company, problems } = readCompany(await fetchSettings(repo))
      const membership = company && membershipOf(company, repo, login)
      if (membership) memberships.push(membership)
      else if (!company) {
        broken ??= { state: 'broken', repo, problems: problems.filter((p) => p.level === 'error').map((p) => `${p.file}${p.line ? `, line ${p.line}` : ''}: ${p.message}`) }
      }
    }
    found = memberships
    if (found.length) return { state: 'found', memberships }
    return broken ?? { state: 'none', login }
  }

  const status = async (): Promise<CompanyStatus> => {
    const login = await deps.login()
    if (!login) return { state: 'offline' }
    const joined = readJoined()
    if (joined && same(joined.login, login)) {
      const membership = localMembership(joined)
      if (membership) return { state: 'joined', membership }
    }
    try { return await find(login) } catch (error) {
      logError('company', error)
      return { state: 'offline' }
    }
  }

  /** Only a company that `status` just found can be joined. */
  const joinCompany = async (repo: string): Promise<boolean> => {
    const membership = found.find((m) => m.repo === repo)
    if (!membership) return false
    mkdirSync(deps.dataDir, { recursive: true })
    const joined: Joined = { repo, login: membership.person.login }
    writeFileSync(`${joinedFile}.tmp`, JSON.stringify(joined))
    renameSync(`${joinedFile}.tmp`, joinedFile)
    logInfo('company', `joined ${repo}`)
    return true
  }

  const run = async (addedFolders: string[], report: (progress: SyncProgress) => void): Promise<SyncResult> => {
    const joined = readJoined()
    const token = deps.token()
    const login = await deps.login()
    if (!joined || !token || !login || !same(joined.login, login)) return { ok: false, reason: 'not-joined' }

    const progress: SyncProgress = {
      settings: { state: 'downloading', percent: 0 },
      systems: (localMembership(joined) ?? found.find((m) => m.repo === joined.repo))?.systems.map((s) => ({ ...s, state: 'waiting', percent: 0 })) ?? [],
    }
    const tell = (): void => report(structuredClone(progress))
    const copy = { home: deps.home, token, urlOf: deps.urlOf }
    tell()

    try {
      await keepCopy(joined.repo, { ...copy, onPercent: (percent) => { progress.settings.percent = percent; tell() } })
    } catch (error) {
      logError('company', error)
      progress.settings = { state: 'failed', percent: 0, message: explainFailure(error) }
      tell()
      return { ok: false, reason: 'failed' }
    }
    const loaded = loadCompany(folderFor(deps.home, joined.repo), lastGoodFile)
    for (const p of loaded.problems) logInfo('company', `${p.file}${p.line ? `:${p.line}` : ''} ${p.message}`)
    const membership = loaded.company && membershipOf(loaded.company, joined.repo, login)
    if (!membership) return { ok: false, reason: loaded.company ? 'removed' : 'failed' }

    progress.settings = { state: 'ready', percent: 100 }
    progress.systems = membership.systems.map((s) => ({ ...s, state: 'waiting', percent: 0 }))
    tell()

    await Promise.all(progress.systems.map(async (system) => {
      try {
        // Someone who used Atlas before joining keeps the copy they have, with their drafts in it.
        for (const added of addedFolders) {
          const real = deps.addedFolder(added)
          if (real && await isCopyOf(real, system.repo, deps.urlOf)) {
            Object.assign(system, { state: 'ready', percent: 100, folder: added })
            return
          }
        }
        system.state = 'downloading'
        tell()
        const folder = await keepCopy(system.repo, {
          ...copy,
          onPercent: (percent) => { if (percent !== system.percent) { system.percent = percent; tell() } },
        })
        deps.allowFolder(folder)
        Object.assign(system, { state: 'ready', percent: 100, folder })
      } catch (error) {
        logError('company', error)
        Object.assign(system, { state: 'failed', percent: 0, message: explainFailure(error) })
      } finally { tell() }
    }))
    return { ok: true, membership }
  }

  /** What the company's settings say about the system in this folder, if it's one of theirs. */
  const settingsFor = async (folder: string): Promise<SystemConfig | undefined> => {
    const joined = readJoined()
    if (!joined) return undefined
    const { company } = loadCompany(folderFor(deps.home, joined.repo), lastGoodFile)
    for (const system of company?.systems ?? []) if (await isFrom(folder, system.repo, deps.urlOf)) return system
    return undefined
  }

  /** Who has to approve changes to these files. Null when the company's settings don't cover this folder. */
  const reviewPlanFor = async (folder: string, files: string[]): Promise<ReviewPlan | null> => {
    const joined = readJoined()
    const system = await settingsFor(folder)
    if (!joined || !system) return null
    const { company } = loadCompany(folderFor(deps.home, joined.repo), lastGoodFile)
    return company && planReview(company, system, loadSystem(folder, system), joined.login, files)
  }

  /** The company's own starting points for new files. Links are skipped, as in the rest of its settings. */
  const standardsFor = async (folder: string): Promise<Standards> => {
    const joined = readJoined()
    if (!joined || !await settingsFor(folder)) return {}
    const standards: Standards = {}
    for (const name of STANDARDS) {
      const file = join(folderFor(deps.home, joined.repo), 'config/standards', `${name}.md`)
      try { if (lstatSync(file).isFile()) standards[name] = readFileSync(file, 'utf-8') } catch { /* Atlas has its own */ }
    }
    return standards
  }

  /** What a draft in this folder has to follow. Null when the company's settings don't cover it. */
  const rulesFor = async (folder: string): Promise<DraftRules | null> => {
    const joined = readJoined()
    const system = await settingsFor(folder)
    if (!joined || !system) return null
    const { company } = loadCompany(folderFor(deps.home, joined.repo), lastGoodFile)
    return company && {
      people: company.people,
      subSystems: system.subSystems,
      standards: await standardsFor(folder),
      needOwners: !!company.guardrails?.agents.jobsNeedApprovedProject,
    }
  }

  /** Who this person works with and what needs approval, from the settings on this computer. */
  const team = (): CompanyTeam | null => {
    const joined = readJoined()
    if (!joined) return null
    const { company } = loadCompany(folderFor(deps.home, joined.repo), lastGoodFile)
    return company ? teamFor(company, joined.login) : null
  }

  /** What the settings say about a system. Null when the person isn't in a company anymore. */
  const about = (system: SystemConfig): SystemAbout | null => {
    const joined = readJoined()
    const icon = joined && iconsOf(loadCompany(folderFor(deps.home, joined.repo), lastGoodFile).company?.systems ?? []).get(system.id)
    return icon ? aboutSystem(system, icon) : null
  }

  /** A system's KPIs, if this person may see them. Their numbers come from the company's server. */
  const metrics = (system: SystemConfig): SystemMetrics | null => {
    const joined = readJoined()
    if (!joined) return null
    const { company } = loadCompany(folderFor(deps.home, joined.repo), lastGoodFile)
    return company ? metricsFor(company, system.id, joined.login) : null
  }

  /** Where the company's server is, if it has one. */
  const serverAddress = (): string | null => {
    const joined = readJoined()
    return (joined && loadCompany(folderFor(deps.home, joined.repo), lastGoodFile).company?.server) ?? null
  }

  /** The company as its admin sees it. GitHub has the last word on what they can change. */
  const admin = async (): Promise<{ repo: string; login: string; company: Company }> => {
    const joined = readJoined()
    const login = await deps.login()
    const company = joined && login && same(joined.login, login) && loadCompany(folderFor(deps.home, joined.repo), lastGoodFile).company
    if (!company) throw new PlainError('Atlas can’t find your company’s settings. Update from Settings, then try again.')
    if (findPerson(company.people, login)?.role !== 'admin') throw new PlainError('Only an admin can do this.')
    return { repo: joined.repo, login, company }
  }

  return {
    status,
    admin,
    fetchSettings,
    team,
    serverAddress,
    about, metrics,
    settingsFor,
    standardsFor,
    reviewPlanFor,
    rulesFor,
    join: joinCompany,
    /** Download what's missing, update the rest, and fix copies that no longer work. One at a time. */
    sync: (addedFolders: string[], report: (progress: SyncProgress) => void): Promise<SyncResult> => {
      running ??= run(addedFolders, report).finally(() => { running = null })
      return running
    },
  }
}
