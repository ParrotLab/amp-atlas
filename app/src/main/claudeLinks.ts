/** The two ways to use Claude on this computer. */
export type ClaudeApp = 'desktop' | 'terminal'

const PROTOCOL: Record<ClaudeApp, string> = { desktop: 'claude://', terminal: 'claude-cli://' }

/** The address each app answers to, for asking the computer whether it's there. */
export const protocolOf = (app: ClaudeApp): string => PROTOCOL[app]

/**
 * A link that opens Claude in a folder with some text ready to finish and send. Claude shows the
 * text and asks about the folder first, so nothing runs by itself.
 * https://support.claude.com/en/articles/14729294 and https://code.claude.com/docs/en/deep-links
 */
export function claudeLink(app: ClaudeApp, folder: string, text: string): string {
  const [path, dir] = app === 'desktop' ? ['code/new', 'folder'] : ['open', 'cwd']
  const about = text ? `&q=${encodeURIComponent(text.slice(0, 5000))}` : ''
  return `${PROTOCOL[app]}${path}?${dir}=${encodeURIComponent(folder)}${about}`
}
