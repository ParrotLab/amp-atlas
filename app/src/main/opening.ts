import { app, dialog, type BrowserWindow } from 'electron'
import { logError } from './logger'

/** How long the page may take before the person is asked what to do. */
const PATIENCE = 20_000
/** Chromium's code for a load that another load replaced. */
const REPLACED = -3

/** Load Atlas's page, and never leave a blank window without saying why. */
export function openPage(window: BrowserWindow, load: () => Promise<void>): void {
  const page = window.webContents
  let timer: ReturnType<typeof setTimeout> | undefined
  let asking = false

  const start = (): void => {
    clearTimeout(timer)
    timer = setTimeout(() => void ask('Atlas is taking a long time to open', `Its page hasn’t loaded after ${PATIENCE / 1000} seconds.`), PATIENCE)
    // A failed load is heard below, with its reason.
    load().catch(() => {})
  }

  const ask = async (message: string, detail: string): Promise<void> => {
    clearTimeout(timer)
    logError('window', `${message}. ${detail}`)
    if (asking || window.isDestroyed()) return
    asking = true
    const { response } = await dialog.showMessageBox(window, { type: 'warning', message, detail, buttons: ['Try again', 'Quit Atlas'], defaultId: 0, cancelId: 0 })
    asking = false
    if (response === 1) app.quit()
    else if (!window.isDestroyed()) start()
  }

  page.on('did-finish-load', () => clearTimeout(timer))
  page.on('did-fail-load', (_event, code, reason, url, isMainFrame) => {
    if (isMainFrame && code !== REPLACED) void ask('Atlas couldn’t open', `${reason || 'Its page didn’t load'} (${code}), at ${url}`)
  })
  page.on('render-process-gone', (_event, { reason }) => {
    if (reason !== 'clean-exit') void ask('Atlas stopped working', `The window closed unexpectedly (${reason}). Anything you saved is safe.`)
  })
  page.on('preload-error', (_event, _path, error) => logError('window', error))
  // Otherwise only the developer tools would show these.
  page.on('console-message', ({ level, message, sourceId, lineNumber }) => {
    if (level === 'error') logError('page', `${message} (${sourceId}:${lineNumber})`)
  })
  window.on('closed', () => clearTimeout(timer))
  start()
}
