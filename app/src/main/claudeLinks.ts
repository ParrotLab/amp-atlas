import type { OwnerRepo } from './githubUrl'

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

/** How Atlas recognizes work that was started in the cloud, whatever Claude names its branch. */
export const cloudMark = (id: string): string => `Atlas-Draft: ${id}`

/**
 * A link that opens a new Claude session in the cloud on one GitHub repository, with the request
 * filled in for the person to send. https://code.claude.com/docs/en/web-quickstart#pre-fill-sessions
 */
export function cloudLink({ owner, repo }: OwnerRepo, id: string, request: string, path?: string): string {
  const text = [
    request.trim().slice(0, 4000),
    ...(path ? [`The file to change: ${path}`] : []),
    `When you’re done, save your work to a new branch and push it. Don’t open a pull request, because a person looks it over in Atlas first. End every commit message with this line, so Atlas can find your work:\n${cloudMark(id)}`,
  ].join('\n\n')
  return `https://claude.ai/code?repositories=${encodeURIComponent(`${owner}/${repo}`)}&prompt=${encodeURIComponent(text)}`
}
