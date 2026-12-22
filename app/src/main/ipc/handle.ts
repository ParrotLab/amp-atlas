import { ipcMain, type IpcMainEvent, type IpcMainInvokeEvent } from 'electron'
import { allowedFolders } from '../allowedFolders'
import { logError } from '../logger'
import { isAppUrl } from '../trust'
import { appLocation, getMainWindow } from '../window'
import { plainError } from '../plainError'

/** Only Atlas's own page, in the main window's top frame, may ask the main process for anything. */
function isTrusted(event: IpcMainEvent | IpcMainInvokeEvent): boolean {
  const frame = event.senderFrame
  return !!frame && frame === getMainWindow()?.webContents.mainFrame && isAppUrl(frame.url, appLocation())
}

/** `ipcMain.handle`, but requests from anywhere other than Atlas's own page are refused. */
export function handle<A extends unknown[]>(channel: string, listener: (...args: A) => unknown): void {
  ipcMain.handle(channel, (event, ...args) => {
    if (!isTrusted(event)) {
      logError('security', `refused ${channel} from ${event.senderFrame?.url ?? 'a closed page'}`)
      throw new Error('Refused')
    }
    return listener(...args as A)
  })
}

/** `handle` for requests about one system: the first argument must be a folder added to Atlas. */
export function handleSystem<A extends unknown[]>(channel: string, listener: (repoPath: string, ...args: A) => unknown): void {
  handle(channel, (repoPath: string, ...args: A) => {
    let folder: string
    try { folder = allowedFolders().check(repoPath) }
    catch (error) { return { ok: false, error: plainError(error) } }
    return listener(folder, ...args)
  })
}

/** `ipcMain.on` with the same check. */
export function listen<A extends unknown[]>(channel: string, listener: (...args: A) => void): void {
  ipcMain.on(channel, (event, ...args) => { if (isTrusted(event)) listener(...args as A) })
}
