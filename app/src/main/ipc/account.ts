import { startDeviceFlow, pollForToken, getIdentity } from '../githubAuth'
import { logError } from '../logger'
import { tokenStore } from '../tokenStore'
import { handle } from './handle'
import { plainError } from '../plainError'

/** Signing in and out with GitHub. */
export function registerAccountHandlers(onSignOut: () => Promise<void>): void {
  handle('auth:startDeviceFlow', async () => {
    try { return { ok: true, ...(await startDeviceFlow()) } } catch (e) { logError('auth', e); return { ok: false, error: plainError(e) } }
  })

  handle('auth:pollToken', async (deviceCode: string, interval: number) => {
    try { const r = await pollForToken(deviceCode, interval); return { ...r, connected: r.ok } } catch (e) { logError('auth', e); return { ok: false, error: plainError(e) } }
  })

  handle('auth:identity', async () => {
    try { return { ok: true, identity: await getIdentity() } } catch { return { ok: true, identity: null } }
  })

  handle('auth:status', async () => ({ connected: tokenStore().getToken() !== null, everConnected: tokenStore().hasEverConnected() }))

  handle('auth:signOut', async () => { tokenStore().clearToken(); void onSignOut(); return { ok: true } })
}
