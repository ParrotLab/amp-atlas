import { randomBytes } from 'crypto'
import { app, shell } from 'electron'
import { claudeLink, cloudLink, protocolOf, type ClaudeApp } from '../claudeLinks'
import { openRepo } from '../git'
import { parseOwnerRepo } from '../githubUrl'
import { logError } from '../logger'
import { plainError } from '../plainError'
import { handle, handleSystem } from './handle'

const isHere = (which: ClaudeApp): boolean => app.getApplicationNameForProtocol(protocolOf(which)) !== ''

/** Opening a draft's folder in the person's own Claude. */
export function registerClaudeHandlers(): void {
  handle('claude:installed', () => ({ desktop: isHere('desktop'), terminal: isHere('terminal') }))

  handleSystem('claude:open', async (folder, which: ClaudeApp, text: string) => {
    const target = which === 'terminal' ? 'terminal' : 'desktop'
    try {
      if (!isHere(target)) return { ok: false, missing: true }
      await shell.openExternal(claudeLink(target, folder, String(text ?? '')))
      return { ok: true }
    } catch (error) { logError('claude:open', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('claude:startInCloud', async (folder, request: string, path?: string) => {
    try {
      const repo = parseOwnerRepo((await openRepo(folder).remote(['get-url', 'origin'])) || '')
      if (!repo) return { ok: false, error: 'This system isn’t on GitHub, so Claude can’t reach it from the cloud.' }
      const id = randomBytes(6).toString('hex')
      await shell.openExternal(cloudLink(repo, id, String(request ?? ''), path ? String(path) : undefined))
      return { ok: true, id }
    } catch (error) { logError('claude:startInCloud', error); return { ok: false, error: plainError(error) } }
  })

  handleSystem('claude:showFolder', async (folder) => {
    const problem = await shell.openPath(folder)
    return problem ? { ok: false, error: plainError(problem) } : { ok: true }
  })
}
