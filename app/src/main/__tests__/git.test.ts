import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { gitEnvironment, openRepo, setAuthor } from '../git'

let dir: string
let before: NodeJS.ProcessEnv
beforeEach(() => {
  before = { ...process.env }
  dir = mkdtempSync(join(tmpdir(), 'atlas git ')) // the space is on purpose, like “AMP Atlas.app”
})
afterEach(() => {
  setAuthor(null)
  process.env = before
  rmSync(dir, { recursive: true, force: true })
})

describe('the Git that comes with Atlas', () => {
  it('works on a computer with no Git, no settings and no name', async () => {
    process.env = { PATH: '/nowhere', HOME: dir }
    setAuthor({ id: 42, login: 'casey', name: 'Casey Lin' })
    const git = openRepo(dir)
    expect((await git.version()).installed).toBe(true)
    await git.init(['-b', 'main'])
    writeFileSync(join(dir, 'a.md'), 'hello')
    await git.add('-A')
    await git.commit('first')
    expect((await git.raw(['log', '-1', '--format=%an|%ae|%cn|%ce'])).trim())
      .toBe('Casey Lin|42+casey@users.noreply.github.com|Casey Lin|42+casey@users.noreply.github.com')
    // A draft in its own folder, next to the first one.
    await git.raw(['worktree', 'add', join(dir, 'a draft'), '-b', 'draft/one'])
    expect(existsSync(join(dir, 'a draft', 'a.md'))).toBe(true)
  })

  it('uses the GitHub username until the person has a name there', () => {
    setAuthor({ id: 7, login: 'morgan', name: null })
    expect(gitEnvironment({}).GIT_AUTHOR_NAME).toBe('morgan')
    setAuthor(null)
    expect(gitEnvironment({})).not.toHaveProperty('GIT_AUTHOR_NAME')
  })

  it('ignores settings that would make Git run something else', async () => {
    const stray = { GIT_SSH_COMMAND: 'touch x', GIT_EXEC_PATH: '/tmp/evil', GIT_DIR: '/tmp/evil', GIT_CONFIG_COUNT: '9', EDITOR: 'vim', PAGER: 'less' }
    const env = gitEnvironment({ PATH: '/usr/bin', LANG: 'en_US.UTF-8', ...stray })
    for (const [key, value] of Object.entries(stray)) expect(env[key]).not.toBe(value)
    expect(env).toMatchObject({ LANG: 'en_US.UTF-8', GIT_TERMINAL_PROMPT: '0' })
    Object.assign(process.env, stray)
    expect((await openRepo(dir).version()).installed).toBe(true)
  })
})
