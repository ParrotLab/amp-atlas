import { app, shell, type BrowserWindow } from 'electron'
import { mkdirSync } from 'fs'
import { allowedFolders } from '../allowedFolders'
import { atlasHome } from '../atlasHome'
import { makeAddSystem } from '../addSystem'
import { makeCompanyService } from '../company'
import { makeCompanySettings } from '../companySettings'
import { getIdentity } from '../githubAuth'
import { logError } from '../logger'
import { makeServer, type Server } from '../server'
import { tokenStore } from '../tokenStore'
import type { NewSystem } from '../../shared/company/newSystem'
import type { Guardrails, Person } from '../../shared/company/schema'
import { listDrafts, listPlanning, listProjects, listPublished } from '../work'
import { searchText } from '../searchText'
import { loadSystem } from '../../shared/system/loadSystem'
import { makeDraftChecks, type DraftChecks } from '../draftChecks'
import { PlainError, plainError } from '../plainError'
import { handle, handleSystem } from './handle'
import { registerServerHandlers } from './server'

const ask = (path: string, init?: RequestInit): Promise<Response> => fetch(`https://api.github.com${path}`, {
  signal: AbortSignal.timeout(30_000),
  ...init,
  headers: { Authorization: `Bearer ${tokenStore().getToken()}`, Accept: 'application/vnd.github+json' },
})

async function get(path: string): Promise<unknown> {
  const res = await ask(path)
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}`)
  return res.json()
}

async function put(path: string, body: object): Promise<unknown> {
  const res = await ask(path, { method: 'PUT', body: JSON.stringify(body) })
  if (!res.ok) throw new Error(`GitHub ${res.status} for ${path}: ${await res.text()}`)
  return res.json()
}

/** Finding the person's company, joining it, and keeping its systems on this computer. */
export function registerCompanyHandlers(getWindow: () => BrowserWindow | null): { signOut: Server['signOut']; checks: DraftChecks } {
  const home = atlasHome()
  const company = makeCompanyService({
    home,
    dataDir: app.getPath('userData'),
    token: () => tokenStore().getToken(),
    // Remembered from signing in, so Atlas opens without waiting for GitHub, and offline too.
    login: async () => tokenStore().getAuthor()?.login ?? (await getIdentity().catch(() => null))?.login ?? null,
    get,
    allowFolder: (folder) => allowedFolders().add(folder),
    addedFolder: (folder) => { try { return allowedFolders().check(folder) } catch { return null } },
  })

  const checks = makeDraftChecks({ rulesFor: company.rulesFor, planFor: company.reviewPlanFor, systemFor: async (folder) => (await company.settingsFor(folder))?.id ?? null, token: () => tokenStore().getToken() })

  const server = makeServer({ address: company.serverAddress, token: () => tokenStore().getToken() })
  const { stopListening } = registerServerHandlers(server, getWindow)

  const adding = makeAddSystem({
    admin: company.admin,
    settings: company.fetchSettings,
    get,
    put,
    copy: () => {
      const token = tokenStore().getToken()
      if (!token) throw new PlainError('You’re signed out. Sign in again from Settings.')
      return { home, token }
    },
  })
  const settings = makeCompanySettings({ admin: company.admin, settings: company.fetchSettings, get, put })
  const answer = <T extends object>(name: string, work: () => Promise<T>) => work().then((r) => ({ ok: true, ...r }), (error: unknown) => {
    logError(name, error)
    return { ok: false, error: plainError(error) }
  })

  handle('company:repos', () => answer('company:repos', async () => ({ repos: await adding.repos() })))
  handle('company:look', (repo: string) => answer('company:look', async () => ({ look: await adding.look(String(repo)) })))
  handle('company:addSystem', (system: NewSystem) => answer('company:addSystem', () => adding.add(system)))
  handle('company:settings', () => answer('company:settings', async () => ({ settings: await settings.read() })))
  handle('company:changeGuardrails', (wanted: Guardrails) => answer('company:changeGuardrails', async () => { await settings.changeGuardrails(wanted); return {} }))
  handle('company:addPerson', (person: Person) => answer('company:addPerson', async () => { await settings.addPerson(person); return {} }))
  handle('company:changePerson', (person: Person) => answer('company:changePerson', async () => { await settings.changePerson(person); return {} }))
  handle('company:removePerson', (login: string) => answer('company:removePerson', async () => { await settings.removePerson(String(login)); return {} }))
  handle('company:status', () => company.status())
  handle('company:join', (repo: string) => company.join(repo))
  handle('company:sync', async (addedFolders: string[]) => {
    try {
      return await company.sync(Array.isArray(addedFolders) ? addedFolders : [], (progress) => {
        getWindow()?.webContents.send('company:progress', progress)
      })
    } catch (error) {
      logError('company', error)
      return { ok: false, reason: 'failed' }
    }
  })
  handleSystem('system:read', async (folder) => {
    try {
      const settings = await company.settingsFor(folder)
      return { ok: true, id: settings?.id ?? null, name: settings?.name ?? null, about: settings ? company.about(settings) : null, metrics: settings ? company.metrics(settings) : null, system: loadSystem(folder, settings) }
    } catch (error) {
      logError('system:read', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handle('company:team', () => company.team())
  handleSystem('system:search', async (folder, query: string) => {
    try { return { ok: true, hits: await searchText(folder, String(query)) } } catch (error) {
      logError('system:search', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handleSystem('system:work', async (folder) => {
    try {
      const [projects, published, drafts] = await Promise.all([listProjects(folder), listPublished(folder), listDrafts(folder)])
      return { ok: true, projects, published, drafts }
    } catch (error) {
      logError('system:work', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handleSystem('system:planning', (folder) => answer('system:planning', async () => ({ planning: await listPlanning(folder) })))
  handleSystem('system:standards', async (folder) => {
    try { return { ok: true, standards: await company.standardsFor(folder) } } catch (error) {
      logError('system:standards', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handleSystem('system:submitCheck', async (folder) => {
    try {
      return { ok: true, check: await checks.draft(folder) }
    } catch (error) {
      logError('system:submitCheck', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handleSystem('system:draftChanges', (folder) => answer('system:draftChanges', async () => ({ changes: await checks.changes(folder) })))
  handleSystem('system:reviewCheck', (folder, number: number) => answer('system:reviewCheck', async () => ({ check: await checks.review(folder, number) })))
  handle('company:showFolder', async () => {
    mkdirSync(home, { recursive: true })
    const error = await shell.openPath(home)
    return { ok: !error }
  })
  return { checks, signOut: () => { stopListening(); return server.signOut() } }
}
