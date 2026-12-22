import { describe, it, expect, vi } from 'vitest'
import { mkdtempSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { simpleGit } from 'simple-git'
import { openRepo } from '../git'
import { ensureHttpsRemote, prepareRemoteAuth, signIn } from '../gitAuth'
import { buildAuthHeader } from '../authHeader'

async function repoWithOrigin(originUrl: string): Promise<string> {
  const dir = mkdtempSync(join(tmpdir(), 'amp-auth-'))
  const git = simpleGit(dir)
  await git.init()
  await git.addRemote('origin', originUrl)
  return dir
}

describe('signIn', () => {
  it('signs in to GitHub only, and keeps the token out of the command', async () => {
    const commands: string[] = []
    const git = signIn(openRepo(await repoWithOrigin('https://github.com/example-org/other-repo.git')), 'tok123')
    git.outputHandler((command, _out, _err, args) => { commands.push([command, ...args].join(' ')) })
    const headerFor = async (url: string) => (await git.raw(['config', '--get-urlmatch', 'http.extraheader', url]).catch(() => '')).trim()
    expect(await headerFor('https://github.com/example-org/other-repo.git')).toBe(buildAuthHeader('tok123'))
    expect(await headerFor('https://example.com/x.git')).toBe('')
    expect(commands.length).toBeGreaterThan(0)
    expect(commands.join('\n')).not.toContain(buildAuthHeader('tok123').split(' ').pop())
  })
})

describe('ensureHttpsRemote', () => {
  it('rewrites an ssh origin to https and returns the new url', async () => {
    const setUrl = vi.fn(async () => {})
    const result = await ensureHttpsRemote('git@github.com:example-org/other-repo.git', setUrl)
    expect(result).toBe('https://github.com/example-org/other-repo.git')
    expect(setUrl).toHaveBeenCalledWith('https://github.com/example-org/other-repo.git')
  })

  it('leaves an already-canonical https origin untouched (no write)', async () => {
    const setUrl = vi.fn(async () => {})
    const result = await ensureHttpsRemote('https://github.com/example-org/other-repo.git', setUrl)
    expect(result).toBe('https://github.com/example-org/other-repo.git')
    expect(setUrl).not.toHaveBeenCalled()
  })

  it('leaves a non-github origin untouched (no write)', async () => {
    const setUrl = vi.fn(async () => {})
    const result = await ensureHttpsRemote('git@gitlab.com:x/y.git', setUrl)
    expect(result).toBe('git@gitlab.com:x/y.git')
    expect(setUrl).not.toHaveBeenCalled()
  })
})

describe('prepareRemoteAuth', () => {
  it('rewrites an ssh origin to https when given a token', async () => {
    const dir = await repoWithOrigin('git@github.com:example-org/other-repo.git')
    const git = openRepo(dir)
    await prepareRemoteAuth(git, 'tok123')
    expect((await git.remote(['get-url', 'origin']))?.trim())
      .toBe('https://github.com/example-org/other-repo.git')
  })

  it('does not touch origin without a token', async () => {
    const dir = await repoWithOrigin('git@github.com:example-org/other-repo.git')
    const git = openRepo(dir)
    await prepareRemoteAuth(git, undefined)
    expect((await git.remote(['get-url', 'origin']))?.trim())
      .toBe('git@github.com:example-org/other-repo.git')
  })
})
