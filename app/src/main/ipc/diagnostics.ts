import { app, ipcMain, shell } from 'electron'
import { readFile } from 'fs/promises'
import { logInfo, logFilePath } from '../logger'

/** The app version and local logs, for support. */
export function registerDiagnosticsHandlers(): void {
  ipcMain.handle('diagnostics:recent', async () => {
    try {
      const text = await readFile(logFilePath(), 'utf-8')
      return { ok: true, text: text.split('\n').slice(-200).join('\n') }
    } catch (error) { return { ok: false, error: String(error), text: '' } }
  })

  ipcMain.handle('diagnostics:reveal', async () => {
    try { shell.showItemInFolder(logFilePath()); return { ok: true } }
    catch (error) { return { ok: false, error: String(error) } }
  })

  // Activity breadcrumbs from the renderer (navigation + key actions).
  ipcMain.on('diagnostics:log', (_event, message: string) => logInfo('ui', String(message)))

  ipcMain.handle('app:version', () => app.getVersion())
}
