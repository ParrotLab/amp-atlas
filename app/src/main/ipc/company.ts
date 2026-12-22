import { app, shell, type BrowserWindow } from 'electron'
import { mkdirSync } from 'fs'
import { allowedFolders } from '../allowedFolders'
import { atlasHome } from '../atlasHome'
import { makeCompanyService } from '../company'
import { getIdentity } from '../githubAuth'
import { logError } from '../logger'
import { tokenStore } from '../tokenStore'
import { aboutSystem } from '../../shared/company/about'
import { listDrafts, listProjects, listPublished } from '../work'
import { searchText } from '../searchText'
import { loadSystem } from '../../shared/system/loadSystem'
import { checkFiles, type SubmitCheck } from '../../shared/drafts/submitCheck'
import { changedFiles, findInDraft, insideOf } from '../submitCheck'
import { plainError } from '../plainError'
import { handle, handleSystem } from './handle'

async function get(path: string): Promise<unknown> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: { Authorization: `Bearer ${tokenStore().getToken()}`, Accept: 'application/vnd.github+json' },
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${path}`)
  return res.json()
}

/** Finding the person's company, joining it, and keeping its systems on this computer. */
export function registerCompanyHandlers(getWindow: () => BrowserWindow | null): void {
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
      return { ok: true, id: settings?.id ?? null, name: settings?.name ?? null, about: settings ? aboutSystem(settings) : null, metrics: settings ? company.metrics(settings) : null, system: loadSystem(folder, settings) }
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
  handleSystem('system:standards', async (folder) => {
    try { return { ok: true, standards: await company.standardsFor(folder) } } catch (error) {
      logError('system:standards', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handleSystem('system:submitCheck', async (folder) => {
    try {
      const files = await changedFiles(folder)
      const { read, exists } = insideOf(folder)
      const check: SubmitCheck = {
        files,
        plan: await company.reviewPlanFor(folder, files.map((f) => f.path)),
        checks: checkFiles(files, read, exists),
        found: await findInDraft(folder),
      }
      return { ok: true, check }
    } catch (error) {
      logError('system:submitCheck', error)
      return { ok: false, error: plainError(error) }
    }
  })
  handle('company:showFolder', async () => {
    mkdirSync(home, { recursive: true })
    const error = await shell.openPath(home)
    return { ok: !error }
  })
}
