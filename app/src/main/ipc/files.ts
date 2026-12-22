import { dialog, ipcMain, type BrowserWindow } from 'electron'
import { join } from 'path'
import { readdir, readFile, writeFile, stat } from 'fs/promises'
import { ensureDir, createFile, move as movePath, del as delPath, listFolders, listFiles } from '../fsops'
import { startWatch, stopWatch } from '../watcher'

/** Reading, writing and watching the files in a system. */
export function registerFileHandlers(getWindow: () => BrowserWindow | null): void {
  ipcMain.handle('fs:readDirectory', async (_event, dirPath: string) => {
    try {
      const entries = await readdir(dirPath, { withFileTypes: true })
      const results = entries
        .filter(entry => !entry.name.startsWith('.') || entry.name === '.claude')
        .map(entry => ({
          name: entry.name,
          isDirectory: entry.isDirectory(),
          path: join(dirPath, entry.name)
        }))
        .sort((a, b) => {
          if (a.isDirectory !== b.isDirectory) return a.isDirectory ? -1 : 1
          return a.name.localeCompare(b.name)
        })
      return { ok: true, entries: results }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('fs:readFile', async (_event, filePath: string) => {
    try {
      const content = await readFile(filePath, 'utf-8')
      return { ok: true, content }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select System Folder'
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true }
    }
    return { ok: true, path: result.filePaths[0] }
  })

  ipcMain.handle('fs:stat', async (_event, filePath: string) => {
    try {
      const stats = await stat(filePath)
      return {
        ok: true,
        stats: {
          size: stats.size,
          isDirectory: stats.isDirectory(),
          modified: stats.mtime.toISOString(),
          created: stats.birthtime.toISOString()
        }
      }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('fs:writeFile', async (_event, filePath: string, content: string) => {
    try {
      await writeFile(filePath, content, 'utf-8')
      return { ok: true }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  // Watch the active system folder and push change batches to the renderer.
  ipcMain.handle('fs:watch', async (_event, repoPath: string) => {
    try {
      await startWatch(repoPath, (paths) => {
        getWindow()?.webContents.send('fs:changed', paths)
      })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('fs:unwatch', async () => {
    stopWatch()
    return { ok: true }
  })

  ipcMain.handle('fs:mkdir', async (_event, path: string) => {
    try { await ensureDir(path); return { ok: true } } catch (error) { return { ok: false, error: String(error) } }
  })

  ipcMain.handle('fs:createFile', async (_event, path: string, content: string) => {
    try { await createFile(path, content); return { ok: true } } catch (error) { return { ok: false, error: String((error as Error).message || error) } }
  })

  ipcMain.handle('fs:move', async (_event, from: string, to: string) => {
    try { await movePath(from, to); return { ok: true } } catch (error) { return { ok: false, error: String((error as Error).message || error) } }
  })

  ipcMain.handle('fs:delete', async (_event, path: string) => {
    try { await delPath(path); return { ok: true } } catch (error) { return { ok: false, error: String((error as Error).message || error) } }
  })

  ipcMain.handle('fs:listFolders', async (_event, root: string) => {
    try { return { ok: true, folders: await listFolders(root) } } catch (error) { return { ok: false, error: String(error), folders: [] } }
  })

  ipcMain.handle('fs:listFiles', async (_event, root: string) => {
    try { return { ok: true, files: await listFiles(root) } } catch (error) { return { ok: false, error: String(error), files: [] } }
  })
}
