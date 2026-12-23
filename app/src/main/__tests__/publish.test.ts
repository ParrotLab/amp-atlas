import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { simpleGit, type SimpleGit } from 'simple-git'

vi.mock('../tokenStore', () => ({ tokenStore: () => ({ getToken: () => 'token', clearToken: () => {} }) }))
import { canSkipApproval, mergePR, UnsentWorkError } from '../github'

let dir: string
let git: SimpleGit
let answers: Record<string, unknown>
let asked: string[]

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'publish-'))
  git = simpleGit(dir)
  await git.init(['-b', 'main'])
  await git.addConfig('user.name', 'Riley'); await git.addConfig('user.email', 'riley@example.com'); await git.addConfig('commit.gpgsign', 'false')
  await git.addRemote('origin', 'https://github.com/demo/system.git')
  await save('Live')
  asked = []
  answers = {}
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    const path = url.replace('https://api.github.com/repos/demo/system', '')
    asked.push(`${init?.method ?? 'GET'} ${path}`)
    return path in answers ? new Response(JSON.stringify(answers[path])) : new Response('{}', { status: 404 })
  }))
})
afterEach(() => { vi.unstubAllGlobals(); rmSync(dir, { recursive: true, force: true }) })

async function save(text: string): Promise<string> {
  writeFileSync(join(dir, 'README.md'), text)
  await git.add('-A'); await git.commit(text)
  return (await git.revparse(['HEAD'])).trim()
}

describe('canSkipApproval', () => {
  const rules = (bypass: string, admin = true) => {
    answers = {
      '': { default_branch: 'main', permissions: { admin } },
      '/rules/branches/main': [{ type: 'deletion', ruleset_id: 1 }, { type: 'pull_request', ruleset_id: 2 }],
      '/rulesets/2': { current_user_can_bypass: bypass },
    }
  }
  it('is true for an admin the approval rule lets past', async () => { rules('always'); expect(await canSkipApproval(dir)).toBe(true) })
  it('is false for an admin the rule still applies to', async () => { rules('never'); expect(await canSkipApproval(dir)).toBe(false) })
  it('is false for everyone else', async () => { rules('always', false); expect(await canSkipApproval(dir)).toBe(false) })
  it('is false when GitHub does not say', async () => { expect(await canSkipApproval(dir)).toBe(false) })
})

describe('mergePR', () => {
  const merge = 'PUT /pulls/7/merge'
  const review = (sha: string) => { answers = { '/pulls/7': { head: { ref: 'draft/spring', sha } }, '/pulls/7/merge': {} } }

  it('publishes when the review has everything', async () => {
    await git.checkoutLocalBranch('draft/spring')
    review(await save('Spring'))
    await mergePR(dir, 7)
    expect(asked).toContain(merge)
  })

  it('refuses while saved changes are missing from the review, even from another version', async () => {
    await git.checkoutLocalBranch('draft/spring')
    review(await save('Spring'))
    await save('Spring, with more')
    await git.checkout('main')
    await expect(mergePR(dir, 7)).rejects.toThrow(UnsentWorkError)
    expect(asked).not.toContain(merge)
  })

  it('refuses while the open draft has unsaved changes', async () => {
    await git.checkoutLocalBranch('draft/spring')
    review(await save('Spring'))
    writeFileSync(join(dir, 'README.md'), 'Not saved yet')
    await expect(mergePR(dir, 7)).rejects.toThrow(UnsentWorkError)
    expect(asked).not.toContain(merge)
  })
})
