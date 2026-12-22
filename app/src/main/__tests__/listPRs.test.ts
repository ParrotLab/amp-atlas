import { afterEach, expect, it, vi } from 'vitest'
import { listPRs } from '../github'

vi.mock('../git', () => ({ openRepo: () => ({ remote: async () => 'https://github.com/larkspur-bakery/kitchen_system.git' }) }))
vi.mock('../tokenStore', () => ({ tokenStore: () => ({ getToken: () => 'pretend', clearToken: () => {} }) }))
afterEach(() => { vi.unstubAllGlobals() })

const pull = (number: number) => ({
  number, title: `Draft ${number}`, state: 'open', user: { login: 'larkspur-riley' }, created_at: '', updated_at: '', head: { ref: `draft/${number}`, sha: `version-${number}` },
  html_url: '', body: null, requested_reviewers: [],
})

it('reads every open draft without asking GitHub for too much at once, and reads each version’s files once', async () => {
  let now = 0
  let most = 0
  const asked: string[] = []
  vi.stubGlobal('fetch', async (url: string) => {
    asked.push(url)
    most = Math.max(most, ++now)
    await new Promise(r => setTimeout(r, 1))
    now--
    const answer = url.includes('/files') ? [{ filename: 'readmes/guide.md' }] : url.includes('state=open') ? Array.from({ length: 40 }, (_, i) => pull(i + 1)) : []
    return new Response(JSON.stringify(answer))
  })
  expect(await listPRs('/kitchen')).toHaveLength(40)
  expect(most).toBeLessThanOrEqual(12)
  await listPRs('/kitchen')
  expect(asked.filter(url => url.includes('/files'))).toHaveLength(40)
})

it('says so when GitHub doesn’t answer, instead of finding nothing', async () => {
  vi.stubGlobal('fetch', async () => new Response('Slow down', { status: 403 }))
  await expect(listPRs('/kitchen')).rejects.toThrow('403')
})
