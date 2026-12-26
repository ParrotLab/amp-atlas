import type { NewUpdate, ReadFrom } from '../../shared/planning/planning'
import { addUpdate, GOING, STATUS, type Going } from '../../shared/planning/planning'
import { composeDocument, parseDocument } from '../utils/fileDocument'
import { longDate } from './planItems'

/** Properties to change. Null takes one out. */
export type PropertyChange = Record<string, string | string[] | null>

/** A file with some of its properties changed and everything else as it was. Null when they can't be read safely. */
export function setProperties(source: string, change: PropertyChange): string | null {
  const { data, body, head, problem } = parseDocument(source)
  if (problem) return null
  const next = { ...data }
  for (const [key, value] of Object.entries(change)) {
    if (value === null || value.length === 0) delete next[key]
    else next[key] = value
  }
  return composeDocument(next, body, head)
}

/** What an update is for. The last three change the project too, so they always say why. */
export type UpdateKind = 'progress' | 'finish' | 'more' | 'stop'

export interface UpdateAnswers {
  kind: UpdateKind
  going: Going
  /** What changed, or why. */
  why: string
  next: string
  /** The new end date, when asking for more time. */
  ends: string
}

/** The entry an answer becomes, and what it changes on the project. */
export function updateFrom(answers: UpdateAnswers, { by, admin, date }: { by: string; admin: boolean; date: string }): { entry: NewUpdate; change: PropertyChange } {
  const { kind, going, why, next, ends } = answers
  const who = `${admin ? 'Decided' : 'Asked for'} by ${by}.`
  const says = {
    progress: [{ label: 'What changed', text: why }],
    finish: [{ label: 'Decision', text: `Finished. ${who}` }, { label: 'What changed', text: why }],
    more: [{ label: 'Decision', text: `More time${ends && `, to ${longDate(ends)}`}. ${who}` }, { label: 'Why', text: why }],
    stop: [{ label: 'Decision', text: `Stopped early. ${who}` }, { label: 'Why', text: why }],
  }[kind]
  return {
    entry: { date, by, status: kind === 'finish' ? 'Finished' : kind === 'stop' ? 'Stopped' : GOING[going], says: [...says, { label: 'Next', text: next }] },
    change: kind === 'finish' ? { status: STATUS.completed } : kind === 'stop' ? { status: STATUS.stopped } : { status: STATUS.progress, ...(ends && { ends }) },
  }
}

export { addUpdate }

export const newPitch = (title: string): string => `# Pitch: ${title}\n\n## Problem\n\n## What will be different\n\n## Not in this project\n`

const BLANK_PLAN = `## Approach

## What has to get done

- [ ] First step

## Milestones

## Not in this project
`
export const newPlan = (title: string): string => `# Plan: ${title}\n\n${BLANK_PLAN}`

/** The headings every breakthrough has, in the order people talk them through. */
export const newBreakthrough = (title: string, sentence: string, properties: PropertyChange): string => setProperties([
  `# ${title}`, '## The breakthrough', sentence.trim() || '[One plain sentence]', '## Why now', '## How we’ll know', '## What’s in the way, in order', '1. [The first thing]',
  '## What we’re not doing', '## If two projects compete', '## Owners and next check',
].join('\n\n') + '\n', properties)!

/** The record that a draft is part of a project. */
export const draftRecord = (draft: { branch: string; title: string; system?: string; by: string; started: string }): string => setProperties('', {
  draft: draft.branch, title: draft.title, system: draft.system ?? null, by: draft.by || null, started: draft.started,
})!

/** Change one file in a draft, making it when it isn't there yet. Tries again when something else changed it in between. */
export async function changeFile(from: ReadFrom, path: string, edit: (source: string) => string | null): Promise<{ ok: true } | { ok: false; error: string }> {
  const at = `${from.folder}/${path}`
  for (let tries = 0; tries < 2; tries++) {
    const before = await window.api.fs.readFile(at)
    const next = edit(before.ok ? before.content ?? '' : '')
    if (next === null) return { ok: false, error: 'This file’s properties aren’t written correctly, so Atlas left them alone. Open the file to fix them.' }
    if (before.ok && next === before.content) return { ok: true }
    const r: { ok: boolean; error?: string; changed?: string } = before.ok ? await window.api.fs.writeFile(at, next, before.content) : await window.api.fs.createFile(at, next)
    if (r.ok) return { ok: true }
    if (r.changed === undefined) return { ok: false, error: r.error ?? 'Atlas couldn’t save this. Try again.' }
  }
  return { ok: false, error: 'This file keeps changing somewhere else. Try again in a moment.' }
}
