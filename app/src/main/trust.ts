import { fileURLToPath } from 'url'
import { PlainError } from './plainError'

export interface AppLocation {
  /** The built page, for packaged apps and previews. */
  indexFile: string
  /** The hot-reload server, in development only. */
  devUrl?: string
}

/** True when a url is Atlas's own page, and not something else loaded into the window. */
export function isAppUrl(url: string, { indexFile, devUrl }: AppLocation): boolean {
  try {
    const parsed = new URL(url)
    if (devUrl) return parsed.origin === new URL(devUrl).origin
    return parsed.protocol === 'file:' && fileURLToPath(new URL(parsed.pathname, 'file://')) === indexFile
  } catch { return false }
}

/** Links that may open in the person's browser or mail app. Anything else could start a program. */
export function isSafeExternalUrl(url: string): boolean {
  try { return ['https:', 'http:', 'mailto:'].includes(new URL(url).protocol) } catch { return false }
}

/** Refuse draft names that git would read as an option instead of a name. */
export function safeBranch(name: string): string {
  if (typeof name !== 'string' || !name || name.startsWith('-')) throw new PlainError('That draft name isn’t valid.')
  return name
}
