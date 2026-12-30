import { writeLink, type PlanLink, type ReadFrom } from '../../shared/planning/planning'
import { composeDocument, parseDocument } from '../utils/fileDocument'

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

/** Change one property. Files write both “owner” and “owners”, so each keeps the word it already has. */
export function setProperty(source: string, key: string, value: string | null): string | null {
  const { data } = parseDocument(source)
  const plural = `${key}s`
  return setProperties(source, { [!(key in data) && plural in data ? plural : key]: value?.trim() || null })
}

/** Put an update at the top, where the newest one goes. */
export function addUpdate(source: string, title: string, update: { date: string; status: string; changed: string; next: string; by: string }): string {
  const { body, head = '' } = parseDocument(source)
  const entry = [`## ${update.date}`, '', `**Status:** ${update.status}`, `**What changed:** ${safe(update.changed)}`, ...(update.next.trim() ? ['', `**Next:** ${safe(update.next)}`] : []), ...(update.by ? ['', `**Confirmed by:** ${update.by}`] : [])].join('\n')
  const text = body.trim() || `# Updates: ${title}`
  const at = text.search(/^##[ \t]+\S/m)
  return `${head}${at < 0 ? `${text}\n\n${entry}\n` : `${text.slice(0, at)}${entry}\n\n${text.slice(at)}\n`}`
}
/** A heading in what someone typed gets smaller, so it can't start another update. */
const safe = (text: string): string => text.trim().replace(/^#{1,2}(?=[ \t])/gm, '###')

/** Add a link after the ones a file has. `known` are the ones it shows from somewhere else, such as the pitch. */
export function addLink(source: string, link: PlanLink, known: PlanLink[]): string | null {
  const { links } = parseDocument(source).data
  const now = Array.isArray(links) ? links.map(String) : typeof links === 'string' && links ? [links] : known.map(writeLink)
  return setProperties(source, { links: [...now, writeLink(link)] })
}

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
