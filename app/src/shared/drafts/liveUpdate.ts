/** What happened when a draft was brought up to date with the Live Version. */
export type LiveUpdate =
  /** Nothing new, or nothing Atlas should do right now. */
  | { state: 'current' }
  | { state: 'updated'; by: string[] }
  /** Newer changes touch files with unsaved edits, so the draft has to be saved first. */
  | { state: 'unsaved' }
  /** The same part changed in both. Nothing was touched. */
  | { state: 'clash'; by: string[]; files: string[] }

/** One file that changed in both places. A version is null when that side deleted the file. */
export interface ClashFile {
  path: string
  /** What both sides started from. Null when both added the file. */
  before: string | null
  published: string | null
  yours: string | null
  /** False for pictures and other files that can only be taken whole. */
  isText: boolean
  publishedBy: string
  publishedAt: string
}

export interface Clash {
  /** The exact versions this was read from, so a choice is never applied to something newer. */
  live: string
  draft: string
  files: ClashFile[]
}

/** What the person decided for one file: one side whole, or the finished text. */
export type ClashChoice = { path: string } & ({ keep: 'published' | 'yours' } | { text: string })
