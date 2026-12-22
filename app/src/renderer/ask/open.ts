import type { ChatAbout } from '../../shared/api/ask'

/** What the person was looking at when they pressed Ask Claude, with its name for them. */
export interface AskedFrom { name: string; about: ChatAbout }

const OPEN = 'amp:ask-claude'

/** Open the Ask Claude panel, from anywhere in Atlas. */
export const askClaudeAbout = (from: AskedFrom | null): void => { window.dispatchEvent(new CustomEvent(OPEN, { detail: from })) }

export function onAskClaude(open: (from: AskedFrom | null) => void): () => void {
  const heard = (e: Event) => open((e as CustomEvent<AskedFrom | null>).detail)
  window.addEventListener(OPEN, heard)
  return () => window.removeEventListener(OPEN, heard)
}
