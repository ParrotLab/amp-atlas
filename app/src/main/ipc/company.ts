import { app, shell, type BrowserWindow } from 'electron'
import { mkdirSync } from 'fs'
import { join } from 'path'
import { allowedFolders } from '../allowedFolders'
import { makeCompanyService } from '../company'
import { getIdentity } from '../githubAuth'
import { logError } from '../logger'
import { tokenStore } from '../tokenStore'
import { handle } from './handle'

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
  // In the person's own folder rather than a hidden one, because Claude has to be able to open drafts here.
  const home = join(app.getPath('home'), 'AMP Atlas')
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
  handle('company:showFolder', async () => {
    mkdirSync(home, { recursive: true })
    const error = await shell.openPath(home)
    return { ok: !error }
  })
}
