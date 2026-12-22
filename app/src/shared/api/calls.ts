import type {
  Agent, CostGroup, Costs, DecideRequest, ErrorCode, InboxItem, InboxItemDetail, InboxType, Job, LogEntry, Me, Page, Run, RunEvent,
  RunStatus, RunSummary, RunType, SystemMetrics, ToolCall,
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
  decide: (id: string, decision: DecideRequest) => InboxItemDetail
  agent: (system: string, id: string) => Agent
  pauseAgent: (system: string, id: string, paused: boolean) => Agent
  jobs: (query: { system?: string }) => Job[]
  pauseJob: (system: string, id: string, paused: boolean) => Job
  runJob: (system: string, id: string) => Run
  runs: (query: RunQuery) => Page<RunSummary>
  run: (id: string) => Run
  /** Oldest first, after a position. */
  runEvents: (id: string, after: number) => RunEvent[]
  cancelRun: (id: string) => Run
  toolCalls: (query: ToolCallQuery) => Page<ToolCall>
  log: (query: PageQuery & { system?: string; since?: string }) => Page<LogEntry>
  costs: (query: { by: CostGroup; from: string; to: string; system?: string }) => Costs
  metrics: (system: string, query: { since?: string; metric?: string }) => SystemMetrics
}

/** Why there's no answer. `not_connected`: the company hasn't set up a server. `offline`: it can't be reached. */
export type NoAnswer = ErrorCode | 'not_connected' | 'offline'

/** `error` is written for the person. */
export type Answer<T> = { ok: true; value: T } | { ok: false; reason: NoAnswer; error: string }

export type AskServer = <K extends keyof ServerCalls>(call: K, ...args: Parameters<ServerCalls[K]>) => Promise<Answer<ReturnType<ServerCalls[K]>>>
