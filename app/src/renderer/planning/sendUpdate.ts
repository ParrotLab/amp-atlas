import type { NewUpdate, PlannedProject } from '../../shared/planning/planning'
import type { OpenSystem } from '../hooks/useEverySystem'
import { workChanged } from '../hooks/useWork'
import { registerDraft, removeDraft } from '../utils/draftStore'
import { firstReviewers } from '../utils/submitDraft'
import { shortDate } from './planItems'
import { changeFile, type UpdateKind } from './planWrite'

export type Sending = UpdateKind | 'confirm'
const STARTS: Record<Sending, string> = { progress: 'Update', finish: 'Finish', more: 'More time', stop: 'Stop', confirm: 'Confirm update' }

/** What every update is called when it's sent, such as “Update: Start the ovens earlier, Jan 5”. */
export const updateTitle = (kind: Sending, project: string, date: string): string => `${STARTS[kind]}: ${project}, ${shortDate(date)}`
/** Whether something sent for approval is an update to this project. */
export const isUpdateTo = (project: string, title: string): boolean => Object.values(STARTS).some(start => title.startsWith(`${start}: ${project}, `))

/** What every update says when it's sent, always in the same order. */
export function updateBody(kind: Sending, project: Pick<PlannedProject, 'title' | 'path'>, entry: NewUpdate | null, changes: string[]): string {
  return [
    `**Project:** ${project.title} (\`${project.path}\`)`,
    ...(entry ? [`**Status:** ${entry.status}`, ...entry.says.filter(s => s.text.trim()).map(s => `**${s.label}:** ${s.text.trim()}`), `**From:** ${entry.by}`] : []),
    `**What this changes:** ${kind === 'confirm' ? 'Confirms the newest entry in its updates.' : 'Adds one entry to its updates.'}${changes.length ? ` Also changes its ${changes.join(' and ')}.` : ''}`,
  ].join('\n\n')
}

/** Finishing, extending and stopping a project always wait for approval. */
const GOES_LIVE: Sending[] = ['progress', 'confirm']

export interface Update { kind: Sending; title: string; body: string; files: { path: string; edit: (source: string) => string | null }[] }

/**
 * Send an update by itself, in one step. It gets a draft of its own, so nothing else goes along with it.
 * When any part doesn't work the draft is taken away again, and what was written stays in the form.
 */
export async function sendUpdate(system: OpenSystem, { kind, title, body, files }: Update): Promise<{ ok: true; asked: string[]; live?: boolean; why?: string; problem?: string } | { ok: false; error: string }> {
  const draft = await window.api.drafts.create(system.folder, title)
  if (!draft.ok || !draft.branch || !draft.folder) return { ok: false, error: `Couldn’t send the update. ${draft.error ?? ''}` }
  const { branch, folder } = draft
  const fail = async (error: string) => {
    await window.api.git.discard(folder)
    await window.api.git.deleteBranch(system.folder, branch)
    return { ok: false as const, error }
  }

  for (const { path, edit } of files) {
    const r = await changeFile({ branch, folder }, path, edit)
    if (!r.ok) return fail(r.error)
  }
  const [looked, people] = await Promise.all([window.api.system.submitCheck(folder), window.api.github.collaborators(folder)])
  if (!looked.ok || !looked.check) return fail(looked.error ?? 'Atlas couldn’t look over the update. Try again.')
  if (looked.check.found.some(f => f.level === 'key')) return fail('This looks like it has a password or key in it. Take it out, then send it again.')
  const saved = await window.api.git.save(folder, title)
  if (!saved.ok) return fail(saved.error ?? 'Couldn’t save the update. Try again.')
  const sent = await window.api.git.publish(folder)
  if (!sent.ok) return fail(sent.error ?? 'Couldn’t send the update. Check your connection, then try again.')

  const asked = firstReviewers(looked.check.plan, []).filter(login => !people.ok || people.collaborators.some(p => p.login.toLowerCase() === login.toLowerCase()))
  const review = await window.api.git.createPR(folder, title, body, asked)
  // It's already on GitHub, so it stays as a draft that can be sent from the editor.
  registerDraft(system.id, branch, title)
  workChanged()
  if (!review.ok && !review.alreadyExists) return { ok: true, asked: [], problem: `Your update is saved as the draft “${title}”, but it wasn’t sent. Open it from Work to send it.` }

  const number = Number(/\/pull\/(\d+)$/.exec(review.url ?? '')?.[1])
  let why: string | undefined
  if (GOES_LIVE.includes(kind) && system.companyId && number) {
    // The company's server decides whether this one can. Without an answer it waits for approval, like anything else.
    const r = await window.api.server.ask('publishUpdate', system.companyId, number)
    if (r.ok && r.value.published) {
      await window.api.git.refreshMain(system.folder)
      const gone = await window.api.git.deleteBranch(system.folder, branch)
      if (gone.ok) removeDraft(system.id, branch)
      workChanged()
      return { ok: true, asked: [], live: true }
    }
    if (r.ok) why = r.value.why ?? undefined
  }
  return { ok: true, asked, why }
}
