import { app, BrowserWindow } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { openRepo, setAuthor } from './git'
import { registerAccountHandlers } from './ipc/account'
import { registerClaudeHandlers } from './ipc/claude'
import { registerCompanyHandlers } from './ipc/company'
import { registerDiagnosticsHandlers } from './ipc/diagnostics'
import { registerDraftHandlers } from './ipc/drafts'
import { registerFileHandlers } from './ipc/files'
import { registerReviewHandlers } from './ipc/reviews'
import { logError, logInfo } from './logger'
import { listenForLinks } from './openLink'
import { tokenStore } from './tokenStore'
import { setupAutoUpdate } from './updater'
import { createWindow, getMainWindow } from './window'

// Dock/menu name in dev (packaged builds get this from productName). Must run before app is ready.
app.setName('AMP Atlas')

process.on('uncaughtException', (err) => logError('uncaught', err))

// A link can be what started Atlas, so this listens before it's ready.
listenForLinks(getMainWindow, createWindow)

app.whenReady().then(() => {
  logInfo('app', `session started · v${app.getVersion()}`)
  electronApp.setAppUserModelId('com.parrotlabs.amp-atlas')
  // Packaged builds get the icon from electron-builder; in dev, brand the dock icon too.
  if (is.dev && process.platform === 'darwin' && app.dock) {
    app.dock.setIcon(join(__dirname, '../../build/icon.png'))
  }
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })
  setAuthor(tokenStore().getAuthor())
  openRepo(app.getPath('userData')).version()
    .then((v) => logInfo('git', v.installed ? `using git ${v}` : 'git is missing'))
    .catch((err) => logError('git', err))
  registerFileHandlers(getMainWindow)
  const { server, checks } = registerCompanyHandlers(getMainWindow)
  registerDraftHandlers(checks)
  registerReviewHandlers(checks)
  registerAccountHandlers(server.signOut)
  registerClaudeHandlers()
  registerDiagnosticsHandlers()
  createWindow()
  setupAutoUpdate(getMainWindow())
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
