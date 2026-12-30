import type { Chat, ChatRequest, ChatSummary, DraftRead, DraftReadRequest, StopState } from './ask'
import type {
  Agent, CostGroup, Costs, DecideRequest, ErrorCode, InboxItem, InboxItemDetail, InboxType, Job, LogEntry, Me, Page, PlaybookRuns, Run, RunEvent,
  RunStatus, RunSummary, RunType, Savings, Scorecard, SystemMetrics, ToolCall,
} from './types'

export interface PageQuery { limit?: number; cursor?: string }
export interface InboxQuery extends PageQuery { group: 'needs-me' | 'fyi' | 'done'; type?: InboxType; system?: string }
export interface RunQuery extends PageQuery {
  system?: string; job?: string; agent?: string; status?: RunStatus; type?: RunType; startedBy?: RunSummary['startedBy']['kind']; since?: string; until?: string
}
export interface ToolCallQuery extends PageQuery {
  system?: string; run?: string; tool?: string; effect?: NonNullable<ToolCall['effect']> | 'not-read'; outcome?: ToolCall['outcome']; since?: string
}

/** Everything the app asks the company's server for. The main process turns each one into a web address. */
export interface ServerCalls {
  me: () => Me
  inbox: (query: InboxQuery) => Page<InboxItem>
  inboxCount: () => { needsMe: number; fyi: number }
  inboxItem: (id: string) => InboxItemDetail
  /** What waits on anyone in one system, for its manager and admins. */
  systemInbox: (system: string) => Page<InboxItem>
  /** Only for whoever asks. It doesn't decide anything. */
  markRead: (id: string, read: boolean) => InboxItem
  decide: (id: string, decision: DecideRequest) => InboxItemDetail
  /** Publish your own changes to work files without a review, for managers and admins. Only that exact version. */
  publishWork: (system: string, number: number, version: string) => { published: true }
  agents: (query: { system?: string }) => Agent[]
  agent: (system: string, id: string) => Agent
  pauseAgent: (system: string, id: string, paused: boolean) => Agent
  jobs: (query: { system?: string }) => Job[]
  pauseJob: (system: string, id: string, paused: boolean) => Job
  runJob: (system: string, id: string) => Run
  runs: (query: RunQuery) => Page<RunSummary>
  run: (id: string) => Run
  /** The newest runs of each playbook in one system. */
  playbookRuns: (query: { system: string }) => PlaybookRuns[]
  /** Oldest first, after a position. */
  runEvents: (id: string, after: number) => RunEvent[]
  cancelRun: (id: string) => Run
  toolCalls: (query: ToolCallQuery) => Page<ToolCall>
  log: (query: PageQuery & { system?: string; since?: string }) => Page<LogEntry>
  savings: (query: { from: string; to: string; system?: string }) => Savings
  costs: (query: { by: CostGroup; from: string; to: string; system?: string }) => Costs
  metrics: (system: string, query: { since?: string; metric?: string }) => SystemMetrics
  /** The newest quarter, unless one is named. */
  scorecard: (query: { quarter?: string }) => Scorecard
  /** Read every number on it again. The server does it in the background. */
  checkScorecard: () => Scorecard
  stop: () => StopState
  /** Stop every agent, or let them work again. */
  stopAll: (stopped: boolean) => StopState
  chats: () => { items: ChatSummary[] }
  chat: (id: string) => Chat
  /** Start a chat, or add to one. */
  askClaude: (chat: string | null, request: ChatRequest) => Chat
  startDraftRead: (request: DraftReadRequest) => DraftRead
  draftRead: (id: string) => DraftRead
  /** Claude's read of a draft that's in review, by its inbox item. */
  reviewRead: (item: string) => DraftRead
}

/** Why there's no answer. `not_connected`: the company hasn't set up a server. `offline`: it can't be reached. */
export type NoAnswer = ErrorCode | 'not_connected' | 'offline'

/** `error` is written for the person. */
export type Answer<T> = { ok: true; value: T } | { ok: false; reason: NoAnswer; error: string }

export type AskServer = <K extends keyof ServerCalls>(call: K, ...args: Parameters<ServerCalls[K]>) => Promise<Answer<ReturnType<ServerCalls[K]>>>
