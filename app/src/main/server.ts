import type { Answer, AskServer, NoAnswer, ServerCalls } from '../shared/api/calls'
import type { ApiError, SignInResponse } from '../shared/api/types'
import { logError } from './logger'

interface Request { method?: 'GET' | 'POST'; path: string; query?: object; body?: object }

const part = encodeURIComponent
const named = (kind: string, system: string, id: string): string => `/v1/${kind}/${part(system)}/${part(id)}`

const REQUESTS: { [K in keyof ServerCalls]: (...args: Parameters<ServerCalls[K]>) => Request } = {
  me: () => ({ path: '/v1/me' }),
  inbox: (query) => ({ path: '/v1/inbox', query }),
  inboxCount: () => ({ path: '/v1/inbox/count' }),
  inboxItem: (id) => ({ path: `/v1/inbox/${part(id)}` }),
  systemInbox: (system) => ({ path: `/v1/systems/${part(system)}/inbox` }),
  markRead: (id, read) => ({ method: 'POST', path: `/v1/inbox/${part(id)}/read`, body: { read } }),
  decide: (id, body) => ({ method: 'POST', path: `/v1/inbox/${part(id)}/decide`, body }),
  publishWork: (system, number, version) => ({ method: 'POST', path: `/v1/systems/${part(system)}/drafts/${part(number)}/publish`, body: { commit: version } }),
  agents: (query) => ({ path: '/v1/agents', query }),
  agent: (system, id) => ({ path: named('agents', system, id) }),
  pauseAgent: (system, id, paused) => ({ method: 'POST', path: `${named('agents', system, id)}/${paused ? 'pause' : 'resume'}` }),
  jobs: (query) => ({ path: '/v1/jobs', query }),
  pauseJob: (system, id, paused) => ({ method: 'POST', path: `${named('jobs', system, id)}/${paused ? 'pause' : 'resume'}` }),
  runJob: (system, id) => ({ method: 'POST', path: `${named('jobs', system, id)}/run` }),
  runs: (query) => ({ path: '/v1/runs', query }),
  run: (id) => ({ path: `/v1/runs/${part(id)}` }),
  playbookRuns: (query) => ({ path: '/v1/playbook-runs', query }),
  runEvents: (id, after) => ({ path: `/v1/runs/${part(id)}/events`, query: { after, limit: 500 } }),
  cancelRun: (id) => ({ method: 'POST', path: `/v1/runs/${part(id)}/cancel` }),
  toolCalls: (query) => ({ path: '/v1/tool-calls', query }),
  log: (query) => ({ path: '/v1/log', query }),
  savings: (query) => ({ path: '/v1/savings', query }),
  costs: (query) => ({ path: '/v1/costs', query }),
  metrics: (system, query) => ({ path: `/v1/metrics/${part(system)}`, query }),
  scorecard: (query) => ({ path: '/v1/scorecard', query }),
  checkScorecard: () => ({ method: 'POST', path: '/v1/scorecard/check' }),
  stop: () => ({ path: '/v1/stop' }),
  stopAll: (stopped) => ({ method: 'POST', path: stopped ? '/v1/stop' : '/v1/start-again' }),
  chats: () => ({ path: '/v1/chats' }),
  chat: (id) => ({ path: `/v1/chats/${part(id)}` }),
  askClaude: (chat, body) => ({ method: 'POST', path: `/v1/chats${chat ? `/${part(chat)}` : ''}`, body }),
  startDraftRead: (body) => ({ method: 'POST', path: '/v1/draft-reads', body }),
  draftRead: (id) => ({ path: `/v1/draft-reads/${part(id)}` }),
  reviewRead: (item) => ({ path: `/v1/inbox/${part(item)}/draft-read` }),
}

const PATIENCE = 30_000
const RENEW_BEFORE = 60_000

export interface ServerDeps {
  /** The server's address from the company's settings. Null until there is one. */
  address: () => string | null
  /** The person's GitHub token. It's only ever sent to sign in. */
  token: () => string | null
  fetch?: typeof fetch
}

class NoReply extends Error {
  constructor(readonly reason: NoAnswer, message: string) { super(message) }
}

/** Asks the company's server for things as the person who's signed in. Their session is only kept in memory, here. */
export function makeServer({ address, token, fetch: send = fetch }: ServerDeps) {
  let session: { address: string; github: string; token: string; until: number } | null = null
  let signingIn: Promise<string> | null = null

  const request = async (base: string, { method = 'GET', path, query, body }: Request, bearer?: string): Promise<Response> => {
    const search = new URLSearchParams(Object.entries(query ?? {}).flatMap(([k, v]) => v === undefined || v === '' ? [] : [[k, String(v)]])).toString()
    try {
      return await send(`${base.replace(/\/+$/, '')}${path}${search && `?${search}`}`, {
        method,
        headers: { Accept: 'application/json', ...(bearer && { Authorization: `Bearer ${bearer}` }), ...(body && { 'Content-Type': 'application/json' }) },
        ...(body && { body: JSON.stringify(body) }),
        // Being sent somewhere else could hand the sign-in to a stranger.
        redirect: 'error',
        signal: AbortSignal.timeout(PATIENCE),
      })
    } catch (error) {
      logError('server', error)
      throw new NoReply('offline', 'Atlas couldn’t reach your company’s server. Check your connection and try again.')
    }
  }

  const read = async (res: Response): Promise<unknown> => {
    const value: unknown = await res.json().catch(() => null)
    if (res.ok && value !== null) return value
    const { error } = (value ?? {}) as Partial<ApiError>
    throw typeof error?.message === 'string' ? new NoReply(error.code, error.message)
      : new NoReply('server_error', 'Your company’s server isn’t working right now. Try again in a few minutes.')
  }

  const signIn = async (base: string, github: string): Promise<string> => {
    if (session?.address === base && session.github === github && session.until > Date.now()) return session.token
    signingIn ??= (async () => {
      const made = await read(await request(base, { method: 'POST', path: '/v1/sign-in', body: { githubToken: github } })) as SignInResponse
      session = { address: base, github, token: made.token, until: Date.parse(made.expiresAt) - RENEW_BEFORE }
      return made.token
    })().finally(() => { signingIn = null })
    return signingIn
  }

  const ask: AskServer = async (call, ...args) => {
    try {
      const base = address()
      if (!base) throw new NoReply('not_connected', 'Your company hasn’t connected Atlas to a server yet.')
      const github = token()
      if (!github) throw new NoReply('signed_out', 'You’re signed out. Sign in again from Settings.')
      const what = REQUESTS[call](...args)
      let res = await request(base, what, await signIn(base, github))
      if (res.status === 401) {
        session = null
        res = await request(base, what, await signIn(base, github))
      }
      return { ok: true, value: await read(res) } as Answer<ReturnType<ServerCalls[typeof call]>>
    } catch (error) {
      if (error instanceof NoReply) return { ok: false, reason: error.reason, error: error.message }
      logError('server', error)
      return { ok: false, reason: 'server_error', error: 'Something went wrong. Try again, and report it from Settings if it keeps happening.' }
    }
  }

  /** Open the stream of live updates. Null when there's no server, nobody is signed in, or it doesn't have one yet. */
  const live = async (signal: AbortSignal): Promise<Response | null> => {
    const base = address()
    const github = token()
    if (!base || !github) return null
    const connect = async (): Promise<Response> => send(`${base.replace(/\/+$/, '')}/v1/live`, {
      headers: { Accept: 'text/event-stream', Authorization: `Bearer ${await signIn(base, github)}` }, redirect: 'error', signal,
    })
    let res = await connect()
    if (res.status === 401) {
      session = null
      res = await connect()
    }
    return res.status === 404 ? null : res
  }

  return {
    ask,
    live,
    knows: (call: string): call is keyof ServerCalls => Object.hasOwn(REQUESTS, call),
    /** Forget the session, and tell the server to as well. */
    signOut: async (): Promise<void> => {
      const old = session
      session = null
      if (old) await request(old.address, { method: 'POST', path: '/v1/sign-out' }, old.token).catch(() => {})
    },
  }
}

export type Server = ReturnType<typeof makeServer>
