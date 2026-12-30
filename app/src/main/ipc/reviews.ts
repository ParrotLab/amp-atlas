import type { DraftChecks } from '../draftChecks'
import * as github from '../github'
import { logError, logInfo } from '../logger'
import { handleSystem } from './handle'
import { plainError } from '../plainError'

/** Reviewing, approving and publishing drafts through GitHub. */
export function registerReviewHandlers(checks: DraftChecks): void {
  handleSystem('git:mergePR', async (repoPath, num: number) => {
    try { logInfo('git', `publish (merge) PR #${num}`); await github.mergePR(repoPath, num, (version) => checks.beforePublishing(repoPath, num, version)); return { ok: true } }
    catch (error) {
      logError('mergePR', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:versionToPublish', async (repoPath, num: number) => {
    try { return { ok: true, version: (await github.versionToPublish(repoPath, num, (version) => checks.beforePublishing(repoPath, num, version))).version } }
    catch (error) { logError('versionToPublish', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('git:latestReview', async (repoPath, num: number) => {
    try { return { ok: true, review: await github.latestReview(repoPath, num) } }
    catch (error) { logError('latestReview', error); return { ok: false, review: null, error: plainError(error) } }
  })

  handleSystem('git:updatePR', async (repoPath, num: number, title: string, body: string, reviewers: string[]) => {
    try { logInfo('git', `update PR #${num}${reviewers.length ? ` · re-request: ${reviewers.join(', ')}` : ''}`); await github.updatePR(repoPath, num, title, body, reviewers); return { ok: true } }
    catch (error) { logError('updatePR', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('git:createPR', async (repoPath, title: string, body: string, reviewers: string[]) => {
    try {
      logInfo('git', `create PR "${title}" · reviewers: ${reviewers.join(', ') || 'none'}`)
      return { ok: true, ...(await github.createPR(repoPath, title, body, reviewers)) }
    } catch (error) {
      logError('createPR', error)
      return { ok: false, error: plainError(error) }
    }
  })

  handleSystem('git:convertPrToDraft', async (repoPath, num: number) => {
    try { await github.convertToDraft(repoPath, num); return { ok: true } }
    catch (error) { logError('convertPrToDraft', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('git:markPrReady', async (repoPath, num: number) => {
    try { await github.markReadyForReview(repoPath, num); return { ok: true } }
    catch (error) { logError('markPrReady', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('git:prStatus', async (repoPath) => {
    try { return { ok: true, ...(await github.prStatus(repoPath)) } } catch (error) { logError('prStatus', error); return { ok: true, hasPR: false, unknown: true } }
  })

  handleSystem('git:checkMerged', async (repoPath) => {
    try { return { ok: true, ...(await github.checkMerged(repoPath)) } } catch { return { ok: true, merged: false } }
  })

  handleSystem('git:listPRs', async (repoPath) => {
    try { return { ok: true, prs: await github.listPRs(repoPath) } } catch (error) { logError('listPRs', error); return { ok: false, prs: [], error: plainError(error) } }
  })

  handleSystem('git:publishedDraft', async (repoPath, branch: string) => {
    try { return { ok: true, published: await github.publishedDraft(repoPath, String(branch)) } } catch (error) { return { ok: false, published: null, error: plainError(error) } }
  })

  handleSystem('git:prDiff', async (repoPath, prNumber: number) => {
    try { return { ok: true, files: await github.prFiles(repoPath, prNumber) } } catch (error) { return { ok: false, error: plainError(error), files: [] } }
  })

  handleSystem('git:fileWatchers', async (repoPath, relPath: string) => {
    try { return { ok: true, watchers: await github.fileWatchers(repoPath, relPath) } }
    catch { return { ok: true, watchers: [] } }
  })

  handleSystem('git:reviewRequestCount', async (repoPath, login: string) => {
    try { return { ok: true, count: await github.reviewRequestCount(repoPath, login) } }
    catch { return { ok: true, count: 0 } }
  })

  handleSystem('git:prFileDiff', async (repoPath, prNumber: number, filePath: string) => {
    try { return { ok: true, ...(await github.prFileDiff(repoPath, prNumber, filePath)) } } catch (error) { return { ok: false, error: plainError(error), lines: [] } }
  })

  handleSystem('git:prFileContent', async (repoPath, prNumber: number, filePath: string) => {
    try { return { ok: true, ...(await github.prFileContent(repoPath, prNumber, filePath)) } } catch (error) { return { ok: false, content: '', error: plainError(error) } }
  })

  handleSystem('git:reviewPR', async (repoPath, prNumber: number, action: 'approve' | 'request-changes', body: string) => {
    try { logInfo('git', `review PR #${prNumber}: ${action}`); await github.reviewPR(repoPath, prNumber, action, body); return { ok: true } } catch (error) { logError('review', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('github:collaborators', async (repoPath) => {
    try { return { ok: true, collaborators: await github.collaborators(repoPath) } } catch (e) { return { ok: false, error: plainError(e), collaborators: [] } }
  })
}
