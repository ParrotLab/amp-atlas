import { ipcMain } from 'electron'
import * as github from '../github'
import { logError, logInfo } from '../logger'

/** Reviewing, approving and publishing drafts through GitHub. */
export function registerReviewHandlers(): void {
  ipcMain.handle('git:mergePR', async (_event, repoPath: string, num: number) => {
    try { logInfo('git', `publish (merge) PR #${num}`); await github.mergePR(repoPath, num); return { ok: true } }
    catch (error) { logError('mergePR', error); return { ok: false, error: String(error) } }
  })

  ipcMain.handle('git:latestReview', async (_event, repoPath: string, num: number) => {
    try { return { ok: true, review: await github.latestReview(repoPath, num) } }
    catch (error) { logError('latestReview', error); return { ok: false, review: null, error: String(error) } }
  })

  ipcMain.handle('git:updatePR', async (_event, repoPath: string, num: number, title: string, body: string, reviewers: string[]) => {
    try { logInfo('git', `update PR #${num}${reviewers.length ? ` · re-request: ${reviewers.join(', ')}` : ''}`); await github.updatePR(repoPath, num, title, body, reviewers); return { ok: true } }
    catch (error) { logError('updatePR', error); return { ok: false, error: String(error) } }
  })

  ipcMain.handle('git:createPR', async (_event, repoPath: string, title: string, body: string, reviewers: string[]) => {
    try {
      logInfo('git', `create PR "${title}" · reviewers: ${reviewers.join(', ') || 'none'}`)
      return { ok: true, ...(await github.createPR(repoPath, title, body, reviewers)) }
    } catch (error) {
      logError('createPR', error)
      return { ok: false, error: String(error) }
    }
  })

  ipcMain.handle('git:convertPrToDraft', async (_event, repoPath: string, num: number) => {
    try { await github.convertToDraft(repoPath, num); return { ok: true } }
    catch (error) { logError('convertPrToDraft', error); return { ok: false, error: String(error) } }
  })

  ipcMain.handle('git:markPrReady', async (_event, repoPath: string, num: number) => {
    try { await github.markReadyForReview(repoPath, num); return { ok: true } }
    catch (error) { logError('markPrReady', error); return { ok: false, error: String(error) } }
  })

  ipcMain.handle('git:prStatus', async (_event, repoPath: string) => {
    try { return { ok: true, ...(await github.prStatus(repoPath)) } } catch { return { ok: true, hasPR: false } }
  })

  ipcMain.handle('git:checkMerged', async (_event, repoPath: string) => {
    try { return { ok: true, ...(await github.checkMerged(repoPath)) } } catch { return { ok: true, merged: false } }
  })

  ipcMain.handle('git:listPRs', async (_event, repoPath: string) => {
    try { return { ok: true, prs: await github.listPRs(repoPath) } } catch { return { ok: true, prs: [] } }
  })

  ipcMain.handle('git:prDiff', async (_event, repoPath: string, prNumber: number) => {
    try { return { ok: true, files: await github.prFiles(repoPath, prNumber) } } catch (error) { return { ok: false, error: String(error), files: [] } }
  })

  ipcMain.handle('git:fileWatchers', async (_event, repoPath: string, relPath: string) => {
    try { return { ok: true, watchers: await github.fileWatchers(repoPath, relPath) } }
    catch { return { ok: true, watchers: [] } }
  })

  ipcMain.handle('git:reviewRequestCount', async (_event, repoPath: string, login: string) => {
    try { return { ok: true, count: await github.reviewRequestCount(repoPath, login) } }
    catch { return { ok: true, count: 0 } }
  })

  ipcMain.handle('git:prFileDiff', async (_event, repoPath: string, prNumber: number, filePath: string) => {
    try { return { ok: true, ...(await github.prFileDiff(repoPath, prNumber, filePath)) } } catch (error) { return { ok: false, error: String(error), lines: [] } }
  })

  ipcMain.handle('git:prFileContent', async (_event, repoPath: string, prNumber: number, filePath: string) => {
    try { return { ok: true, ...(await github.prFileContent(repoPath, prNumber, filePath)) } } catch (error) { return { ok: false, content: '', error: String(error) } }
  })

  ipcMain.handle('git:reviewPR', async (_event, repoPath: string, prNumber: number, action: 'approve' | 'request-changes', body: string) => {
    try { logInfo('git', `review PR #${prNumber}: ${action}`); await github.reviewPR(repoPath, prNumber, action, body); return { ok: true } } catch (error) { logError('review', error); return { ok: false, error: String(error) } }
  })

  ipcMain.handle('github:collaborators', async (_e, repoPath: string) => {
    try { return { ok: true, collaborators: await github.collaborators(repoPath) } } catch (e) { return { ok: false, error: String(e), collaborators: [] } }
  })
}
