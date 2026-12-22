import { diff3Merge } from 'node-diff3'

const splitLines = (text: string): string[] => text.match(/[^\n]*\n|[^\n]+$/g) ?? []

/** Two people's changes to the same file in one text, or null when they changed the same lines. */
export function keepBoth(before: string, theirs: string, mine: string): string | null {
  const parts = diff3Merge(splitLines(theirs), splitLines(before), splitLines(mine), { excludeFalseConflicts: true })
  return parts.every(p => p.ok) ? parts.flatMap(p => p.ok ?? []).join('') : null
}

export type ReconcileDecision = 'ignore' | 'reload' | 'prompt'

/**
 * Decide what to do when an open file may have changed on disk.
 * - disk === lastWritten  → nothing really changed (or it was our own autosave)
 * - editor === lastWritten → editor is clean → adopt disk silently
 * - otherwise             → editor and disk both diverged → ask the user
 */
export function reconcileDecision(diskContent: string, lastWritten: string, editorContent: string): ReconcileDecision {
  if (diskContent === lastWritten) return 'ignore'
  if (editorContent === lastWritten) return 'reload'
  return 'prompt'
}
