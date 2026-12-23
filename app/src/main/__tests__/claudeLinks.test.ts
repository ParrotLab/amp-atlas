import { expect, it } from 'vitest'
import { claudeLink, cloudLink } from '../claudeLinks'

const FOLDER = '/Users/sam/AMP Atlas/Drafts/demo & co/spring'

it('opens the Claude app and Claude Code on the draft’s folder', () => {
  const desktop = new URL(claudeLink('desktop', FOLDER, 'Help me change a.md: '))
  expect([desktop.protocol, desktop.host + desktop.pathname]).toEqual(['claude:', 'code/new'])
  expect(Object.fromEntries(desktop.searchParams)).toEqual({ folder: FOLDER, q: 'Help me change a.md: ' })
  const terminal = new URL(claudeLink('terminal', FOLDER, ''))
  expect([terminal.protocol, terminal.host]).toEqual(['claude-cli:', 'open'])
  expect(Object.fromEntries(terminal.searchParams)).toEqual({ cwd: FOLDER })
})

it('keeps a folder name from adding anything to the link', () => {
  const link = new URL(claudeLink('desktop', '/x&q=do this?#', 'y'))
  expect(link.searchParams.getAll('q')).toEqual(['y'])
})

it('opens a cloud session on the system’s repository, with a line to find its work by', () => {
  const link = new URL(cloudLink({ owner: 'larkspur', repo: 'demo_system' }, 'abc123abc123', ' Say we open at 8 & close at 5 ', 'readmes/guide.md'))
  expect(link.origin + link.pathname).toBe('https://claude.ai/code')
  expect([...link.searchParams.keys()]).toEqual(['repositories', 'prompt'])
  expect(link.searchParams.get('repositories')).toBe('larkspur/demo_system')
  const text = link.searchParams.get('prompt')!
  expect(text.startsWith('Say we open at 8 & close at 5\n\nThe file to change: readmes/guide.md\n\n')).toBe(true)
  expect(text.endsWith('\nAtlas-Draft: abc123abc123')).toBe(true)
})
