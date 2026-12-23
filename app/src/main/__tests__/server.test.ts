import { beforeEach, describe, expect, it, vi } from 'vitest'
import { makeServer } from '../server'

vi.mock('../logger', () => ({ logError: vi.fn() }))

const ADDRESS = 'https://atlas.larkspur.example'
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
const refused = (status: number, code: string, message: string) => json({ error: { code, message } }, status)

let github: string | null
let address: string | null
let signIns: number
let expiresAt: string
let answer: (path: string) => Response
let sent: { url: string; init: RequestInit }[]

const send = vi.fn(async (url: string | URL | Request, init: RequestInit = {}) => {
  sent.push({ url: String(url), init })
  if (String(url).endsWith('/v1/sign-in')) return json({ token: `atlas-${++signIns}`, expiresAt, me: {} })
  return answer(String(url).slice(ADDRESS.length))
})
const open = () => makeServer({ address: () => address, token: () => github, fetch: send as unknown as typeof fetch })
const bearer = (i: number) => (sent[i].init.headers as Record<string, string>).Authorization

beforeEach(() => {
  github = 'gh-casey'; address = ADDRESS; signIns = 0; sent = []
  expiresAt = new Date(Date.now() + 12 * 3_600_000).toISOString()
  answer = () => json({ needsMe: 2, fyi: 1 })
})

describe('the company’s server', () => {
  it('signs in once and uses that session, so the GitHub token is only sent to sign in', async () => {
    const server = open()
    const both = await Promise.all([server.ask('inboxCount'), server.ask('inboxCount')])
    expect(both).toEqual([{ ok: true, value: { needsMe: 2, fyi: 1 } }, { ok: true, value: { needsMe: 2, fyi: 1 } }])
    expect(signIns).toBe(1)
    expect(sent.filter(s => JSON.stringify(s).includes('gh-casey')).map(s => s.url)).toEqual([`${ADDRESS}/v1/sign-in`])
    expect(bearer(1)).toBe('Bearer atlas-1')
    expect(sent.every(s => s.init.redirect === 'error')).toBe(true)
  })

  it('signs in again when the session has ended, and only tries once more', async () => {
    const server = open()
    await server.ask('inboxCount')
    let first = true
    answer = () => { if (first) { first = false; return refused(401, 'signed_out', 'Sign in again.') } return json({ needsMe: 0, fyi: 0 }) }
    expect(await server.ask('inboxCount')).toEqual({ ok: true, value: { needsMe: 0, fyi: 0 } })
    answer = () => refused(401, 'signed_out', 'Sign in again.')
    expect(await server.ask('inboxCount')).toEqual({ ok: false, reason: 'signed_out', error: 'Sign in again.' })
    expect(signIns).toBe(3)
  })

  it('never uses one person’s session for the next', async () => {
    const server = open()
    await server.ask('inboxCount')
    github = 'gh-riley'
    await server.ask('inboxCount')
    expect(signIns).toBe(2)
    expect(bearer(3)).toBe('Bearer atlas-2')
  })

  it('ends the session when someone signs out', async () => {
    const server = open()
    await server.ask('inboxCount')
    answer = () => json({ ok: true })
    await server.signOut()
    expect(sent.at(-1)!.url).toBe(`${ADDRESS}/v1/sign-out`)
    github = null
    expect(await server.ask('inboxCount')).toMatchObject({ ok: false, reason: 'signed_out' })
  })

  it('writes addresses safely and leaves out filters that aren’t set', async () => {
    const server = open()
    await server.ask('runs', { system: 'kitchen', job: undefined, limit: 50 })
    await server.ask('runJob', 'kitchen', '../../v1/sign-out')
    expect(sent[1].url).toBe(`${ADDRESS}/v1/runs?system=kitchen&limit=50`)
    expect(sent[2]).toMatchObject({ url: `${ADDRESS}/v1/jobs/kitchen/..%2F..%2Fv1%2Fsign-out/run`, init: { method: 'POST' } })
    expect(server.knows('runs')).toBe(true)
    expect(server.knows('constructor')).toBe(false)
  })

  it('says what went wrong in words for the person', async () => {
    const server = open()
    answer = () => refused(409, 'already_decided', 'Riley already took care of this.')
    expect(await server.ask('decide', 'i1', { action: 'approve' })).toEqual({ ok: false, reason: 'already_decided', error: 'Riley already took care of this.' })
    answer = () => new Response('<h1>Bad gateway</h1>', { status: 502 })
    expect(await server.ask('inboxCount')).toMatchObject({ ok: false, reason: 'server_error' })
    answer = () => { throw new TypeError('fetch failed') }
    expect(await server.ask('inboxCount')).toMatchObject({ ok: false, reason: 'offline' })
    address = null
    const before = sent.length
    expect(await server.ask('inboxCount')).toMatchObject({ ok: false, reason: 'not_connected' })
    expect(sent.length).toBe(before)
  })
})

describe('the stream of live updates', () => {
  const never = new AbortController().signal
  it('uses the session, signs in again when it has ended, and waits when the server doesn’t have one', async () => {
    let first = true
    answer = () => first ? (first = false, refused(401, 'signed_out', 'Sign in')) : new Response('')
    expect((await open().live(never))?.status).toBe(200)
    expect(signIns).toBe(2)
    expect(sent.filter(s => s.url.endsWith('/v1/live')).every(s => !JSON.stringify(s).includes('gh-casey') && s.init.redirect === 'error')).toBe(true)
    answer = () => refused(404, 'not_found', 'No')
    expect(await open().live(never)).toBeNull()
    address = null
    expect(await open().live(never)).toBeNull()
  })
})
