import { app, shell } from 'electron'
import { readFile } from 'fs/promises'
import { logInfo, logFilePath } from '../logger'
import { takeWaitingPage } from '../openLink'
import { handle, listen } from './handle'
import { plainError } from '../plainError'

/** The app version and local logs, for support. */
export function registerDiagnosticsHandlers(): void {
  handle('diagnostics:recent', async () => {
    try {
      const text = await readFile(logFilePath(), 'utf-8')
      return { ok: true, text: text.split('\n').slice(-200).join('\n') }
    } catch (error) { return { ok: false, error: plainError(error), text: '' } }
  })

  handle('diagnostics:reveal', async () => {
    try { shell.showItemInFolder(logFilePath()); return { ok: true } }
    catch (error) { return { ok: false, error: plainError(error) } }
  })

  // Activity breadcrumbs from the renderer (navigation + key actions).
  listen('diagnostics:log', (message: string) => logInfo('ui', String(message)))

  handle('app:version', () => app.getVersion())
  handle('app:waitingPage', () => takeWaitingPage())
}
