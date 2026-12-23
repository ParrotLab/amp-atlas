import { useToast } from '../components/Toast'
import { GET_CLAUDE_URL } from '../utils/claude'

/** Open a draft in the person's own Claude with some text ready to send, and say so if it can't. */
export function useAskClaude() {
  const { showToast } = useToast()
  return async (folder: string, which: 'desktop' | 'terminal', text: string) => {
    const r = await window.api.claude.open(folder, which, text)
    if (r.ok) showToast('Opening Claude. It may ask you to confirm the folder first.')
    else if (r.missing && which === 'desktop') showToast('The Claude app isn’t on this computer yet.', { label: 'Get Claude', onClick: () => { window.open(GET_CLAUDE_URL) } })
    else if (r.missing) showToast('Claude Code isn’t ready on this computer. Open it once, send it a message, then try again.')
    else showToast(r.error ?? 'Claude didn’t open. Try again.')
  }
}
