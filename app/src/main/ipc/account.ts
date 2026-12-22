import { ipcMain } from 'electron'
import { startDeviceFlow, pollForToken, getIdentity } from '../githubAuth'
import { logError } from '../logger'
import { tokenStore } from '../tokenStore'

/** Signing in and out with GitHub. */
export function registerAccountHandlers(): void {
  ipcMain.handle('auth:startDeviceFlow', async () => {
    try { return { ok: true, ...(await startDeviceFlow()) } } catch (e) { logError('auth', e); return { ok: false, error: String(e) } }
  })

  ipcMain.handle('auth:pollToken', async (_e, deviceCode: string, interval: number) => {
    try { const r = await pollForToken(deviceCode, interval); return { ...r, connected: r.ok } } catch (e) { logError('auth', e); return { ok: false, error: String(e) } }
  })

  ipcMain.handle('auth:identity', async () => {
    try { return { ok: true, identity: await getIdentity() } } catch { return { ok: true, identity: null } }
  })

  ipcMain.handle('auth:status', async () => ({ connected: tokenStore().getToken() !== null, everConnected: tokenStore().hasEverConnected() }))

  ipcMain.handle('auth:signOut', async () => { tokenStore().clearToken(); return { ok: true } })
}
