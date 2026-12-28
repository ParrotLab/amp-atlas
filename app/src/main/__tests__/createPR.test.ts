import { afterEach, expect, it, vi } from 'vitest'
import { createPR } from '../github'

vi.mock('../git', () => ({
  openRepo: () => ({
    remote: async () => 'https://github.com/larkspur-bakery/kitchen_system.git',
    status: async () => ({ current: 'draft/spring' }),
    branch: async () => ({ all: ['main', 'draft/spring'] }),
  }),
}))
vi.mock('../tokenStore', () => ({ tokenStore: () => ({ getToken: () => 'pretend', clearToken: () => {} }) }))
afterEach(() => { vi.unstubAllGlobals() })

/** GitHub with this review already open for the draft, or none. Returns what it was asked to change. */
function github(open?: { title: string; body: string | null; draft: boolean }) {
  const changes: { what: string; sent: Record<string, unknown> }[] = []
  const pull = { ...open, number: 58, state: 'open', merged_at: null, html_url: 'https://github.com/pull/58', node_id: 'node-58' }
  vi.stubGlobal('fetch', async (url: string, init: RequestInit = {}) => {
    const { pathname, searchParams } = new URL(url)
    if (init.method) changes.push({ what: `${init.method} ${pathname.replace('/repos/larkspur-bakery/kitchen_system', '')}`, sent: JSON.parse(String(init.body)) })
    if (!init.method && searchParams.get('state') === 'open') {
      expect(searchParams.get('head')).toBe('larkspur-bakery:draft/spring')
      return new Response(JSON.stringify(open ? [pull] : []))
    }
    if (init.method === 'POST' && pathname.endsWith('/pulls') && open) return new Response('A pull request already exists', { status: 422 })
    return new Response(JSON.stringify(pathname === '/graphql' ? { data: {} } : pull))
  })
  return changes
}

it('starts a review when the draft has none', async () => {
  const changes = github()
  expect(await createPR('/kitchen', 'Spring', 'New menu', ['riley'])).toEqual({ url: 'https://github.com/pull/58' })
  expect(changes.map(c => c.what)).toEqual(['POST /pulls', 'POST /pulls/58/requested_reviewers'])
})

it('sends the review that is already there, keeping what it says', async () => {
  const changes = github({ title: 'Spring menu', body: 'Why it matters', draft: true })
  expect(await createPR('/kitchen', 'draft/spring', 'New menu', ['riley'])).toEqual({ url: 'https://github.com/pull/58' })
  expect(changes.map(c => c.what)).toEqual(['PATCH /pulls/58', 'POST /pulls/58/requested_reviewers', 'POST /graphql'])
  expect(changes[0].sent).toEqual({ title: 'Spring menu', body: 'Why it matters\n\nNew menu' })
  expect(changes[2].sent.query).toContain('markPullRequestReadyForReview')
})

it('doesn’t repeat what the review already says, or its being ready', async () => {
  const changes = github({ title: 'Spring menu', body: 'New menu', draft: false })
  await createPR('/kitchen', 'draft/spring', 'New menu', [])
  expect(changes).toEqual([{ what: 'PATCH /pulls/58', sent: { title: 'Spring menu', body: 'New menu' } }])
})
