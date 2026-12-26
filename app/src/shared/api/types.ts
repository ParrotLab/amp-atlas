/**
 * What the backend's API sends and accepts. This file has no imports, so the app can copy it as is.
 *
 * Times are ISO 8601 in UTC. Dates are YYYY-MM-DD in the company's time zone. Money is US dollars.
 * Fields may be added at any time, so ignore ones you don't know. Changing or removing one needs /v2.
 */

export type Role = 'user' | 'manager' | 'admin'

/** Every response that isn't 2xx. `message` can be shown to people as is. */
export interface ApiError { error: { code: ErrorCode; message: string } }
export type ErrorCode =
  | 'bad_request'      // 400
  | 'signed_out'       // 401: sign in again
  | 'not_allowed'      // 403
  | 'not_found'        // 404: also used when it's in a system this person can't open
  | 'already_decided'  // 409: someone else was first. Read the item again to see who
  | 'conflict'         // 409
  | 'server_error'     // 500
  | 'not_available'    // 503: GitHub, Claude or a setting is missing or down

/** Lists come newest first. Send `next` back as `cursor` to get more. */
export interface Page<T> { items: T[]; next: string | null }

export interface PersonRef { login: string; name: string }

// Signing in ---------------------------------------------------------------------------------

/** POST /v1/sign-in. The GitHub token is used once to prove who this is, and isn't kept. */
export interface SignInRequest { githubToken: string }
export interface SignInResponse { token: string; expiresAt: string; me: Me }

/** GET /v1/me */
export interface Me {
  login: string
  name: string
  role: Role
  company: string
  timeZone: string
  stalledAfterDays: number
  /** Only the systems this person may open. */
  systems: System[]
  /** Set for admins when the settings have a mistake and older ones are in use. */
  settingsProblems?: { file: string; line: number | null; message: string }[]
}

// Systems ------------------------------------------------------------------------------------

/** GET /v1/systems, GET /v1/systems/:system */
export interface System {
  id: string
  name: string
  repo: string
  color: string
  summary: string | null
  manager: PersonRef
  subSystems: { id: string; name: string; manager: PersonRef }[]
  /** When the database last matched GitHub. */
  syncedAt: string | null
}

/** GET /v1/systems/:system/playbooks */
export interface Playbook {
  system: string
  id: string
  name: string
  kind: 'playbook' | 'sop'
  path: string
  description: string
  subSystem: string | null
  runMode: 'interactive' | 'autonomous' | null
  stage: 'draft' | 'live' | 'future'
  grade: 'A' | 'B' | 'C' | 'F' | null
  owner: string | null
}

// Agents and jobs ----------------------------------------------------------------------------

export interface Paused { at: string; by: PersonRef }

/**
 * GET /v1/agents?system=, GET /v1/agents/:system/:agent
 * POST /v1/agents/:system/:agent/pause and /resume (admins). Pausing stops new runs, not open ones.
 */
export interface Agent {
  system: string
  id: string
  name: string
  path: string
  description: string
  runMode: 'interactive' | 'autonomous' | null
  owner: string | null
  playbooks: string[]
  tools: string[]
  paused: Paused | null
  /** Atlas's own playbook-runner, which has no file, so `path` is empty. */
  builtIn?: true
  /** Left out for people who can't see runs. */
  lastRun?: RunSummary | null
  /** Admins only. */
  model?: string | null
  budgetUsd?: number | null
}

export type JobTrigger =
  | { schedule: string; timeZone: string }
  /** Something outside Atlas starts it, such as "slack" or "clickup". */
  | { event: string }
  /** Only started by hand. */
  | { manual: true }

/**
 * Managers and admins. GET /v1/jobs?system=, GET /v1/jobs/:system/:job
 * Admins only: POST /v1/jobs/:system/:job/pause, /resume and /run. /run answers with a Run.
 */
export interface Job {
  system: string
  id: string
  name: string
  /** What it does. Null when its file doesn't say. */
  description: string | null
  path: string
  agent: string
  playbooks: string[]
  trigger: JobTrigger
  owner: PersonRef
  project: string | null
  retries: number
  /** How long a person would take to do what one run does. Null when its file doesn't say. */
  humanMinutesSaved: number | null
  /** Why this job can't run as it's written. */
  problem: string | null
  /** When its schedule starts it next. Null without a schedule, and while it can't start. */
  nextAt: string | null
  paused: Paused | null
  lastRun: RunSummary | null
  /** Admins only. */
  budgetUsd?: number | null
  /** Admins only. What an hour of that person costs. */
  humanHourlyUsd?: number | null
}

// Runs ---------------------------------------------------------------------------------------

export type RunType = 'agent_session' | 'prompt_step' | 'script'
export type RunStatus = 'queued' | 'running' | 'waiting' | 'done' | 'failed' | 'cancelled' | 'stopped_at_budget'

/**
 * Managers and admins, for the systems they can open.
 * GET /v1/runs?system=&job=&agent=&status=&type=&startedBy=system|person|agent&since=&until=&limit=&cursor=
 */
export interface RunSummary {
  id: string
  title: string
  type: RunType
  status: RunStatus
  system: string | null
  /** Null when its playbooks aren't all in one sub-system. */
  subSystem: string | null
  job: string | null
  agent: string | null
  startedBy: { kind: 'system' | 'person' | 'agent'; id: string | null; name: string | null }
  try: number
  maxTries: number
  /** Only when the agent reports its steps. */
  step: { name: string; number: number | null; total: number | null } | null
  createdAt: string
  startedAt: string | null
  endedAt: string | null
  error: string | null
  /** What recorded it: atlas, schedule, a trigger such as “slack-key:slack”, or an import such as airtable. */
  source: string
  /** Admins only. */
  usage?: Usage
}

/** Null means it wasn't reported. It never means zero. */
export interface Usage {
  model: string | null
  inputTokens: number | null
  outputTokens: number | null
  cacheReadTokens: number | null
  cacheWriteTokens: number | null
  costUsd: number | null
  budgetUsd: number | null
}

/** GET /v1/runs/:run. Admins can also POST /v1/runs/:run/cancel */
export interface Run extends RunSummary {
  summary: string | null
  outputUrl: string | null
  playbooks: { system: string; id: string; name: string; version: string | null }[]
  /** The run this one tried again, and the one that tried this again. */
  retryOf: string | null
  retriedBy: string | null
  /** The run whose session had ended, when this one carries on from it. */
  continues: string | null
  /** Someone said a failed run is fine after all. Its error stays. Older servers leave this out. */
  markedDone?: { by: PersonRef; at: string; note: string | null } | null
  toolCalls: ToolCall[]
  inboxItems: { id: string; type: InboxType; title: string; status: InboxStatus }[]
  /** Admins only: the full session in the Claude Console. */
  consoleUrl?: string | null
}

/** Managers and admins. GET /v1/playbook-runs?system=. Playbooks that never ran are left out. */
export interface PlaybookRuns {
  playbook: string
  /** The newest 14, the newest first. */
  runs: { id: string; status: RunStatus; at: string }[]
}

/** GET /v1/runs/:run/events?after=&limit=. Oldest first. `after` is the last position you have. */
export interface RunEvent {
  id: string
  position: number
  at: string
  type: 'message' | 'tool' | 'tool_result' | 'error' | 'retry' | 'status' | 'step' | 'request' | 'other'
  text: string
  tool: string | null
  failed: boolean
}

// Inbox --------------------------------------------------------------------------------------

export type InboxType = 'review_draft' | 'approve_action' | 'needs_input' | 'take_action' | 'agent_issue' | 'notice'

/**
 * open: needs someone. decided: answered, and the work it allows isn't finished.
 * done, failed, cancelled: closed. An approved action is only `done` once it worked.
 */
export type InboxStatus = 'open' | 'decided' | 'done' | 'failed' | 'cancelled'

export type InboxAction =
  | 'publish' | 'approve' | 'send_back'     // review_draft
  | 'approve' | 'reject'                    // approve_action
  | 'answer'                                // needs_input
  | 'done' | 'cannot'                       // take_action
  | 'fix' | 'run_again' | 'complete' | 'pause_agent' | 'resolve' // agent_issue
  | 'mark_read'                             // notice

/**
 * GET /v1/inbox?group=needs-me|fyi|done&type=&system=&limit=&cursor=
 * needs-me comes soonest due first. The others come newest first.
 * GET /v1/inbox/count answers { needsMe, fyi }. Only needsMe belongs on a badge.
 */
export interface InboxItem {
  id: string
  type: InboxType
  status: InboxStatus
  title: string
  system: string | null
  subSystem: string | null
  asked: PersonRef[]
  from: { kind: 'system' | 'person' | 'agent'; id: string | null; name: string | null }
  run: string | null
  createdAt: string
  dueAt: string | null
  decision: { action: InboxAction; text: string | null; by: PersonRef; at: string } | null
  closedAt: string | null
  /** Whether this person has read it, which says nothing about it being done. Older servers leave this out. */
  read?: boolean
}

/** GET /v1/inbox/:item */
export interface InboxItemDetail extends InboxItem {
  /** Markdown. */
  body: string
  /** What this person can do right now. Empty when they can only look. */
  actions: InboxAction[]
  details: InboxDetails
  /** What happened after the decision, such as why sending failed. */
  result: string | null
  /** The new run, when deciding this started one. A fix carries on in the same run. Older servers leave this out. */
  startedRun?: string | null
  /** Why the run can't carry on with a fix, in a sentence for people. */
  resumeProblem?: string | null
}

export type InboxDetails =
  | {
      type: 'review_draft'
      repo: string
      number: number
      url: string
      author: string
      files: string[]
      /** Each approval it needs, and whether it has it. */
      approvals: { about: string; why: string | null; ask: PersonRef | null; approved: boolean }[]
    }
  | {
      type: 'approve_action'
      tool: string
      /** Exactly what will be sent to the tool. */
      input: Record<string, unknown>
      /** The parts of `input` that may be changed while approving. */
      editable: string[]
      peopleReached: number
      sensitive: boolean
      /** Why only an admin can approve it, when that's so. */
      adminBecause: string | null
    }
  | { type: 'needs_input'; question: string; options: string[] }
  | { type: 'take_action'; url: string | null; linkName: string | null; clickupTask: string | null }
  | { type: 'agent_issue'; agent: string | null; job: string | null; error: string; tries: number }
  | { type: 'notice'; url: string | null }

/**
 * POST /v1/inbox/:item/decide. Answers with the InboxItemDetail.
 * The first decision counts. A second one gets `already_decided`.
 *
 * review_draft is different: approve, send back or publish on GitHub first, as the person, and then
 * send the action here. The backend checks GitHub itself, and answers `conflict` if it isn't there.
 */
export interface DecideRequest {
  action: InboxAction
  /** Needed for send_back, reject, answer, cannot and fix. */
  text?: string
  /** approve_action only: the changed parts of `input`. */
  edits?: Record<string, unknown>
}

// Action log ---------------------------------------------------------------------------------

/**
 * Managers and admins. GET /v1/tool-calls?system=&run=&tool=&effect=&outcome=&since=&limit=&cursor=
 * effect=not-read leaves out calls that only looked at something, and keeps the ones nobody can be sure about.
 */
export interface ToolCall {
  id: string
  at: string
  tool: string
  /** Null when the tool isn't one of ours, so what it did isn't known. */
  effect: 'read' | 'change' | 'send' | 'delete' | 'pay' | null
  /** stopped: a limit held it back. */
  outcome: 'started' | 'worked' | 'failed' | 'stopped'
  by: { kind: 'person' | 'agent'; id: string | null; name: string | null }
  system: string | null
  run: string | null
  peopleReached: number
  sensitive: boolean
  summary: string
  error: string | null
  inboxItem: string | null
  /** Who approved this exact action. Null when it didn't need it, or a limit stopped it. */
  approvedBy: PersonRef | null
}

/** Managers and admins. GET /v1/log?system=&since=&limit=&cursor= */
export interface LogEntry {
  id: string
  at: string
  by: { kind: 'system' | 'person' | 'agent'; id: string | null; name: string | null }
  /** Such as run.started, inbox.decided, agent.paused, person.role_changed, draft.published. */
  action: string
  subject: { kind: string; id: string }
  system: string | null
  details: Record<string, unknown>
}

// Cost ---------------------------------------------------------------------------------------

export type CostGroup = 'agent' | 'playbook' | 'system' | 'model' | 'started-by' | 'day'

/** Admins only. GET /v1/costs?by=&from=&to=&system= */
export interface Costs {
  from: string
  to: string
  totalUsd: number
  /** Runs whose cost was never reported, so the total isn't mistaken for everything. */
  runsWithoutCost: number
  monthToDateUsd: number
  monthlyLimitUsd: number | null
  /**
   * A run with several playbooks is split evenly between them, so rows add up to the total.
   * With by=started-by the key starts with its kind, such as "person:riley".
   */
  rows: { key: string; name: string; runs: number; costUsd: number; inputTokens: number; outputTokens: number }[]
}

/**
 * Admins only. GET /v1/savings?from=&to=&system= What jobs saved, worked out from their runs with what each job's
 * file says now. Runs without a job aren't in it.
 */
export interface Savings {
  from: string
  to: string
  /** Finished runs, the only ones that save time. */
  runs: number
  hours: number
  /** What those hours would have cost. */
  humanUsd: number
  /** What the same jobs cost in AI, with the runs that didn't finish. */
  aiUsd: number
  /** Finished runs that aren't in `humanUsd`, because their job doesn't say the minutes, the hourly cost or both. */
  runsWithoutEstimate: number
  runsWithoutCost: number
  /** Most hours first. The estimates and what follows from them are null when the job's file doesn't say. */
  rows: {
    system: string; job: string; name: string; runs: number; minutesPerRun: number | null; hourlyUsd: number | null
    hours: number | null; humanUsd: number | null; aiUsd: number; runsWithoutCost: number
  }[]
}

// Metrics ------------------------------------------------------------------------------------

export interface MetricValue {
  metric: string
  name?: string
  subSystem?: string
  unit: 'number' | 'percent' | 'dollars' | 'hours'
  /** Both days included. No `from` means a count at that moment. */
  window: { from?: string; to: string }
  measuredAt: string
  source: string
  value: number | null
  error?: string
}

/** Managers and admins. GET /v1/metrics/:system?since=YYYY-MM-DD&metric= */
export interface SystemMetrics {
  system: string
  /** The newest read, even when it failed. Null when nothing was ever read. */
  lastRead: { at: string; error: string | null } | null
  /** For each metric and window: the newest value, and the last good one when the newest failed. */
  values: MetricValue[]
}

// Scorecard ----------------------------------------------------------------------------------

/** Admins only. GET /v1/scorecard?quarter= The newest quarter with a finished week, unless one is named.
 *  POST /v1/scorecard/check reads every number again in the background, and answers with the newest quarter. */
export interface Scorecard {
  quarter: { name: string; from: string; to: string }
  /** Every quarter that can be asked for, newest first. */
  quarters: string[]
  /** All of the quarter's weeks, Monday to Sunday, also the ones that haven't happened. */
  weeks: { from: string; to: string }[]
  finishedWeeks: number
  /** The numbers are being read again because someone asked. */
  checking: boolean
  /** The north star first. */
  metrics: ScorecardMetric[]
}
export interface ScorecardMetric {
  id: string
  name: string
  unit: 'number' | 'dollars'
  better: 'higher' | 'lower'
  northStar: boolean
  how: string
  source: string
  /** One for each week. Null when it isn't over or has no number yet. */
  values: (number | null)[]
  /** What a week's number leaves out, if anything. */
  notes: (string | null)[]
  /** The finished weeks added up. */
  total: number | null
  /** For the whole quarter. A metric has this or a weekly goal, or neither. */
  goal: number | null
  /** Where the total should be by now to reach the quarter's goal. */
  pace: number | null
  /** For each week by itself. */
  weeklyGoal: number | null
  /** How the newest week compares with the weekly goal, or the total with the pace. Null without a goal. */
  state: 'on-target' | 'near' | 'off' | null
  /** The newest reading, even when it failed. */
  lastRead: { at: string; error: string | null } | null
}

// Live updates -------------------------------------------------------------------------------

/**
 * GET /v1/live, a stream of server-sent events. Read it with fetch, because it needs the sign-in
 * header. Each message has an `event` name and JSON `data`, and only holds what this person may see.
 *
 * hello         sent first, every time. Anything may have changed while the app wasn't connected, so read again
 * inbox         something in their inbox changed. `arrived` is set when they were just asked, for a notification
 * run           a run started, moved to another step or ended (managers and admins)
 * changed       read this part again
 * signed-out    sign in again. The stream ends
 *
 * A line that starts with a colon arrives every 25 seconds. After a minute without one, connect again.
 */
export type LiveEvent =
  | { event: 'hello'; data: { needsMe: number; fyi: number } }
  | { event: 'inbox'; data: { item: string; needsMe: number; fyi: number; arrived: InboxItem | null } }
  | { event: 'run'; data: RunSummary }
  | { event: 'changed'; data: { what: 'system' | 'metrics' | 'settings' | 'stop'; system: string | null } }
  | { event: 'signed-out'; data: Record<string, never> }

// For systems, not people. These use a service key --------------------------------------------

/** POST /v1/report/metrics */
export interface MetricsReport { version: 1; system: string; values: MetricValue[] }

/**
 * POST /v1/report/runs. For prompt steps and scripts that run outside Claude's agents. Answers { id }.
 * Send it as `running` before the work starts and again when it ends, with the same source and externalId.
 */
export interface RunReport {
  source: string
  externalId: string
  type: 'prompt_step' | 'script'
  title: string
  status: 'running' | 'done' | 'failed' | 'cancelled'
  system?: string
  job?: string
  agent?: string
  playbooks?: string[]
  startedAt?: string
  endedAt?: string
  model?: string
  inputTokens?: number
  outputTokens?: number
  cacheReadTokens?: number
  cacheWriteTokens?: number
  /** Left out: worked out from the model and tokens when the model's price is known. */
  costUsd?: number
  outputUrl?: string
  error?: string
}

/**
 * POST /v1/report/sessions, with a key that can report runs. For a session of a Claude agent that
 * something else started in the same workspace. Answers { id }. Atlas reads its steps, tokens and cost
 * by itself, but not what was said. Send it again each time the conversation goes on, in case a notice gets lost.
 */
export interface SessionReport {
  /** What started it, such as "slack". */
  source: string
  /** Claude's own id for the session. */
  session: string
  title: string
  system?: string
  job?: string
  agent?: string
  playbooks?: string[]
}

/**
 * POST /v1/report/usage, with a key that can report usage. For agents whose work stays out of Atlas. Answers { saved }.
 * The app never shows it. Send a row again whenever its numbers change. It replaces the one before it.
 */
export interface UsageReport {
  /** What reports it. Keep it the same when its key is replaced, or the numbers count twice. */
  source: string
  rows: UsageRow[]
}
/** What one session used on one day in the company's time zone. */
export interface UsageRow {
  session: string
  /** Like 2026-12-22. */
  day: string
  kind: 'dm' | 'channel' | 'job' | 'worker'
  /** The conversation it belongs to. A worker has the one that started it. */
  thread: string
  /** Who started the conversation. Null when a schedule did. */
  person: string | null
  /** Their GitHub login, when they have one. */
  login: string | null
  inputTokens: number
  outputTokens: number
  cacheReadTokens: number
  cacheWriteTokens: number
  costUsd: number
}

/** POST /v1/start/:system/:job. For Slack, ClickUp and other triggers. Answers { id }. */
export interface StartRequest {
  /** What set it off, such as "slack". */
  from: string
  /** The same id never starts a job twice. */
  externalId: string
  /** What the agent should know about this one, in words. */
  request?: string
}

/** GET /v1/started/:run, with the key that started it. How it's going, or how it went. */
export interface StartedRun {
  id: string
  /** The run that's doing the work now. It's another one after a new try, or when an answer came after the session had ended. */
  now: string
  /** waiting: a person has to answer something in the inbox first. */
  status: RunStatus
  startedAt: string | null
  endedAt: string | null
  /** What the agent said it got done. */
  summary: string | null
  outputUrl: string | null
  error: string | null
}
