import { expect, it } from 'vitest'
import { claudeLink } from '../claudeLinks'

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
