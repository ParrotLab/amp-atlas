import { app } from 'electron'
import { handle } from './handle'

const opens = (link: string): boolean => app.getApplicationNameForProtocol(link) !== ''

/** Whether the person's own Claude is on this computer, for setting up and Settings. */
export function registerClaudeHandlers(): void {
  handle('claude:installed', () => ({ desktop: opens('claude://'), terminal: opens('claude-cli://') }))
}
