import { dialog, type BrowserWindow } from 'electron'
import { join } from 'path'
import { readdir, readFile, writeFile, stat } from 'fs/promises'
import { allowedFolders } from '../allowedFolders'
import { ensureDir, createFile, move as movePath, del as delPath, listFolders, listFiles, replaceFile } from '../fsops'
import { startWatch, stopWatch } from '../watcher'
import { handle } from './handle'
import { logError } from '../logger'
import { plainError } from '../plainError'

/** Reading, writing and watching the files in a system. */
export function registerFileHandlers(getWindow: () => BrowserWindow | null): void {
  handle('fs:readDirectory', async (dirPath: string) => {
    try {
      const entries = await readdir(allowedFolders().check(dirPath), { withFileTypes: true })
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
      return { ok: false, error: plainError(error) }
    }
  })

  handle('fs:readFile', async (filePath: string) => {
    try {
      const content = await readFile(allowedFolders().check(filePath), 'utf-8')
      return { ok: true, content }
    } catch (error) {
      return { ok: false, error: plainError(error) }
    }
  })

  handle('dialog:selectFolder', async () => {
    const result = await dialog.showOpenDialog({
      properties: ['openDirectory'],
      title: 'Select System Folder'
    })
    if (result.canceled || result.filePaths.length === 0) {
      return { ok: false, canceled: true }
    }
    allowedFolders().add(result.filePaths[0])
    return { ok: true, path: result.filePaths[0] }
  })

  handle('system:adoptFolders', (paths: string[]) => {
    allowedFolders().adopt(Array.isArray(paths) ? paths : [])
    return { ok: true }
  })

  handle('system:forgetFolder', (path: string) => {
    allowedFolders().remove(path)
    return { ok: true }
  })

  handle('fs:stat', async (filePath: string) => {
    try {
      const stats = await stat(allowedFolders().check(filePath))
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
      return { ok: false, error: plainError(error) }
    }
  })

  handle('fs:writeFile', async (filePath: string, content: string, expected?: string) => {
    try {
      if (expected !== undefined) return replaceFile(allowedFolders().check(filePath), content, expected)
      await writeFile(allowedFolders().check(filePath), content, 'utf-8')
      return { ok: true }
    } catch (error) {
      logError('fs:writeFile', error); return { ok: false, error: plainError(error) }
    }
  })

  // Watch the active system folder and push change batches to the renderer.
  handle('fs:watch', async (repoPath: string) => {
    try {
      allowedFolders().check(repoPath)
      // Watch the path as the page knows it, so the changes it reports match its open files.
      await startWatch(repoPath, (paths) => {
        getWindow()?.webContents.send('fs:changed', paths)
      })
      return { ok: true }
    } catch (error) {
      return { ok: false, error: plainError(error) }
    }
  })

  handle('fs:unwatch', async () => {
    stopWatch()
    return { ok: true }
  })

  handle('fs:mkdir', async (path: string) => {
    try { await ensureDir(allowedFolders().check(path)); return { ok: true } } catch (error) { logError('fs:mkdir', error); return { ok: false, error: plainError(error) } }
  })

  handle('fs:createFile', async (path: string, content: string) => {
    try { await createFile(allowedFolders().check(path), content); return { ok: true } } catch (error) { logError('fs:createFile', error); return { ok: false, error: plainError(error) } }
  })

  handle('fs:move', async (from: string, to: string) => {
    try { await movePath(allowedFolders().checkEntry(from), allowedFolders().checkEntry(to)); return { ok: true } } catch (error) { logError('fs:move', error); return { ok: false, error: plainError(error) } }
  })

  handle('fs:delete', async (path: string) => {
    try { await delPath(allowedFolders().checkEntry(path)); return { ok: true } } catch (error) { logError('fs:delete', error); return { ok: false, error: plainError(error) } }
  })

  handle('fs:listFolders', async (root: string) => {
    try { return { ok: true, folders: await listFolders(allowedFolders().check(root)) } } catch (error) { return { ok: false, error: plainError(error), folders: [] } }
  })

  handle('fs:listFiles', async (root: string) => {
    try { return { ok: true, files: await listFiles(allowedFolders().check(root)) } } catch (error) { return { ok: false, error: plainError(error), files: [] } }
  })
}
