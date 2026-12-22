import { app, shell } from 'electron'
import { claudeLink, protocolOf, type ClaudeApp } from '../claudeLinks'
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

  handleSystem('claude:showFolder', async (folder) => {
    const problem = await shell.openPath(folder)
    return problem ? { ok: false, error: plainError(problem) } : { ok: true }
  })
}
