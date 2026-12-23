import { shell, BrowserWindow, Menu, MenuItem } from 'electron'
import { join } from 'path'
import { is } from '@electron-toolkit/utils'
import { openPage } from './opening'
import { isAppUrl, isSafeExternalUrl, type AppLocation } from './trust'

let mainWindow: BrowserWindow | null = null

export function getMainWindow(): BrowserWindow | null {
  return mainWindow
}

export function appLocation(): AppLocation {
  return {
    indexFile: join(__dirname, '../renderer/index.html'),
    devUrl: is.dev ? process.env['ELECTRON_RENDERER_URL'] : undefined,
  }
}

/** Open the main window. */
export function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 900,
    minHeight: 600,
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 12 },
    backgroundColor: '#F5F0EB',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: true,
      spellcheck: true
    }
  })

  mainWindow.on('closed', () => { mainWindow = null })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    if (isSafeExternalUrl(details.url)) shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // The window only ever shows Atlas. A link or dropped file must not replace it.
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, appLocation())) event.preventDefault()
  })

  // Copying text is the only browser permission Atlas uses.
  mainWindow.webContents.session.setPermissionRequestHandler((_contents, permission, callback) => {
    callback(permission === 'clipboard-sanitized-write')
  })

  // Native right-click menu: spell-check suggestions in editable fields plus the standard
  // cut/copy/paste/select-all. Electron ships no default editing context menu, so without this
  // handler right-clicking anywhere in the app (including the editor) does nothing.
  mainWindow.webContents.on('context-menu', (_event, params) => {
    const menu = new Menu()

    // Spelling: suggestions for the misspelled word under the cursor, then "Add to Dictionary".
    for (const suggestion of params.dictionarySuggestions) {
      menu.append(new MenuItem({
        label: suggestion,
        click: () => mainWindow?.webContents.replaceMisspelling(suggestion),
      }))
    }
    if (params.misspelledWord) {
      if (params.dictionarySuggestions.length === 0) {
        menu.append(new MenuItem({ label: 'No spelling suggestions', enabled: false }))
      }
      menu.append(new MenuItem({
        label: 'Add to Dictionary',
        click: () => mainWindow?.webContents.session.addWordToSpellCheckerDictionary(params.misspelledWord),
      }))
      menu.append(new MenuItem({ type: 'separator' }))
    }

    // Standard editing actions. Cut/Paste only make sense in editable fields; Copy also works
    // on a plain text selection (e.g. the read-only Live Version).
    const { editFlags } = params
    if (params.isEditable) {
      menu.append(new MenuItem({ role: 'cut', enabled: editFlags.canCut }))
      menu.append(new MenuItem({ role: 'copy', enabled: editFlags.canCopy }))
      menu.append(new MenuItem({ role: 'paste', enabled: editFlags.canPaste }))
      menu.append(new MenuItem({ type: 'separator' }))
      menu.append(new MenuItem({ role: 'selectAll' }))
    } else if (params.selectionText) {
      menu.append(new MenuItem({ role: 'copy', enabled: editFlags.canCopy }))
      menu.append(new MenuItem({ role: 'selectAll' }))
    }

    if (menu.items.length > 0) menu.popup()
  })

  const { devUrl, indexFile } = appLocation()
  const window = mainWindow
  openPage(window, () => devUrl ? window.loadURL(devUrl) : window.loadFile(indexFile))
}
