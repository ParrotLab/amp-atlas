import { describe, expect, it } from 'vitest'
import { PlainError, plainError } from '../plainError'

const JARGON = /\b(git|github|branch|merge|commit|repo|repository|pull request|remote|fatal)\b|ENO|EPERM|\d{3}/i

describe('plainError', () => {
  it.each([
    ['GitHub 405: {"message":"At least 1 approving review is required by reviewers with write access."}', /needs an approval/],
    ['GitHub 405: {"message":"Repository rule violations found\\n\\nWaiting on code owner review"}', /rules don’t allow/],
    ['GitHub 405: {"message":"Pull Request is not mergeable"}', /bring it up to date/],
    ['GitHub 422: {"message":"Unprocessable Entity","errors":["Can not approve your own pull request"]}', /your own draft/],
    ['GitHub 403: {"message":"API rate limit exceeded for user"}', /Wait a few minutes/],
    ['GitHub 404: {"message":"Not Found"}', /access/],
    ['GitHub 502: Bad gateway', /connect/],
    ["fatal: unable to access 'https://github.com/demo/ops.git/': The requested URL returned error: 403", /access/],
    ["fatal: unable to access 'https://github.com/demo/ops.git/': Could not resolve host: github.com", /internet/],
    ['TypeError: fetch failed', /internet/],
    ['! [rejected] draft/x -> draft/x (non-fast-forward)', /another computer/],
    ["remote: error: GH013: Repository rule violations found for refs/heads/main.", /rules/],
    ["fatal: a branch named 'draft/spring' already exists", /already a draft/],
    ["error: pathspec 'draft/nope' did not match any file(s) known to git", /isn’t there/],
    ['error: Your local changes to the following files would be overwritten by checkout:\n\tREADME.md', /Save your draft/],
    ["fatal: Unable to create '/x/.git/index.lock': File exists.", /Another app/],
    ["Error: ENOENT: no such file or directory, open '/x/network connection.md'", /isn’t there/],
    ["Error: EPERM: operation not permitted, rename '/x/a.md'", /won’t let Atlas/],
    ['TypeError: Cannot read properties of undefined', /Something went wrong/],
  ])('explains %s', (raw, expected) => {
    const said = plainError(new Error(raw))
    expect(said).toMatch(expected)
    expect(said).not.toMatch(JARGON)
  })

  it('keeps messages that were already written for people', () => {
    expect(plainError(new PlainError('Pick a name first.'))).toBe('Pick a name first.')
  })
})
