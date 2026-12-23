/**
 * Ask Claude, Claude's read of a draft, and stopping every agent. Like types.ts, this file has no
 * imports, so the app and the backend can each keep the same copy.
 *
 * Claude can take longer than one request may, so asking answers right away with `working: true`.
 * The app then reads the same address again until it's false.
 */

// Ask Claude ---------------------------------------------------------------------------------

/** What the person was looking at when they asked. A hint for Claude, never a permission. */
export interface ChatAbout {
  system?: string
  subSystem?: string
  /** A file in that system, by path from its top. */
  path?: string
  /** An agent in that system. */
  agent?: string
  run?: string
}

/** Something an answer is based on. Only ever things this person may open. */
export type ChatSource =
  | { kind: 'file'; system: string; path: string; name: string }
  | { kind: 'metric'; system: string; metric: string; name: string; measuredAt: string }
  | { kind: 'run'; run: string; name: string }
  | { kind: 'inbox'; item: string; name: string }
  | { kind: 'system'; system: string; name: string }
  | { kind: 'page'; page: 'scorecard' | 'costs' | 'action-log'; name: string }

/** Numbers that are easier to compare as bars. */
export interface ChatBars {
  title: string
  unit: 'number' | 'percent' | 'dollars' | 'hours'
  rows: { name: string; value: number }[]
}

/**
 * A change Claude suggests. Claude and the backend never write it to GitHub: the app puts it in a
 * new draft on the person's computer when they choose to open it.
 */
export interface ChatProposal {
  id: string
  system: string
  /** The draft's name, such as “Retry the evening check”. */
  title: string
  why: string
  /** Each file whole, as it should become. `before` is the text Claude worked from, null for a new file. */
  files: { path: string; before: string | null; after: string }[]
}

export interface ChatMessage {
  id: string
  by: 'person' | 'claude'
  at: string
  /** Markdown. */
  text: string
  sources: ChatSource[]
  bars: ChatBars[]
  proposals: ChatProposal[]
  /** Set when Claude couldn't answer. Can be shown to people as is. */
  error: string | null
}

/** GET /v1/chats answers { items: ChatSummary[] }: this person's own, newest first. */
export interface ChatSummary { id: string; title: string; at: string }

/**
 * POST /v1/chats with a ChatRequest starts one, POST /v1/chats/:chat adds to it, and
 * GET /v1/chats/:chat reads it. All three answer with a Chat. Someone else's chat is `not_found`.
 */
export interface Chat extends ChatSummary {
  /** Oldest first. */
  messages: ChatMessage[]
  working: boolean
  /** What Claude is doing now, such as “Reading 3 files”. */
  doing: string | null
}
export interface ChatRequest { question: string; about?: ChatAbout }

// Claude's read of a draft -------------------------------------------------------------------

/**
 * POST /v1/draft-reads with a DraftReadRequest, then GET /v1/draft-reads/:read. Both answer with a
 * DraftRead. For a draft that's in review, GET /v1/inbox/:item/draft-read answers with the read of
 * its newest version, and starts one if there isn't any.
 */
export interface DraftReadRequest {
  system: string
  title: string
  /** `before` is null for a new file, `after` for a removed one. */
  files: { path: string; before: string | null; after: string | null }[]
}

export interface DraftRead {
  id: string
  working: boolean
  /** What changed, in a few plain lines the person can edit before sending. Markdown. */
  summary: string
  /** What an approver should look at. Empty when nothing stood out. Advice, never a decision. */
  notes: {
    about: 'brand' | 'meaning' | 'risk'
    /** Null when it's about the draft as a whole. */
    path: string | null
    message: string
  }[]
  error: string | null
}

// Stop all agents ----------------------------------------------------------------------------

/**
 * GET /v1/stop. Admins: POST /v1/stop and POST /v1/start-again. All three answer with a StopState.
 * Stopping refuses new runs and interrupts the open ones, keeping each session so it can carry on.
 * Agents and jobs an admin paused one by one stay paused after starting again.
 */
export interface StopState {
  stopped: { at: string; by: { login: string; name: string } } | null
  /** Runs that were open when it was stopped, or are open now. */
  runs: number
}
