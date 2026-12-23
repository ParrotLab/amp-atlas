import type { SimpleGit } from 'simple-git'
import { buildAuthHeader } from './authHeader'
import { SIGN_IN_SETTING } from './git'
import { toHttpsRemoteUrl } from './githubUrl'

/**
 * Sign Git in to GitHub as the token's owner, for everything this instance does from now on, so it
 * never depends on a saved password or an ssh key. The token goes in Git's environment, because
 * other people and programs on the computer can read a running command's arguments.
 */
export function signIn(git: SimpleGit, token: string): SimpleGit {
  return git
    .env('GIT_CONFIG_COUNT', '1')
    .env('GIT_CONFIG_KEY_0', SIGN_IN_SETTING)
    .env('GIT_CONFIG_VALUE_0', buildAuthHeader(token))
}

/**
 * Normalize a repo's origin to the canonical HTTPS url so token auth applies.
 * Rewrites (via `setUrl`) only when origin is a GitHub remote that isn't already
 * canonical https; leaves non-GitHub or already-canonical remotes untouched.
 * Returns the url the caller should treat as origin going forward.
 */
export async function ensureHttpsRemote(
  currentUrl: string,
  setUrl: (url: string) => Promise<void>,
): Promise<string> {
  const https = toHttpsRemoteUrl(currentUrl)
  if (!https || https === currentUrl) return currentUrl
  await setUrl(https)
  return https
}

/**
 * Get a repo ready to talk to GitHub: point origin at https, so the sign-in applies even to repos
 * downloaded over ssh, and sign in. Without a token nothing changes.
 */
export async function prepareRemoteAuth(git: SimpleGit, token?: string): Promise<void> {
  if (!token) return
  const current = (await git.remote(['get-url', 'origin']))?.trim() || ''
  await ensureHttpsRemote(current, async (url) => { await git.remote(['set-url', 'origin', url]) })
  signIn(git, token)
}
