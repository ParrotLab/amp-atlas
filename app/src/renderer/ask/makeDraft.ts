import type { ChatProposal } from '../../shared/api/ask'
import { matches, RUNS_BY_ITSELF } from '../../shared/company/review'
import { registerDraft } from '../utils/draftStore'
import { showDraft } from '../utils/openVersion'

/** A file inside the system that a suggestion may change. Never Git's own, or one that runs things by itself. */
const allowed = (path: string): boolean =>
  !!path && !path.includes('\\') && !path.startsWith('/')
  && path.split('/').every(part => part && part !== '.' && part !== '..' && part.toLowerCase() !== '.git')
  && !RUNS_BY_ITSELF.files.some(files => matches(files, path))

/**
 * Put what Claude suggests in a new draft. It only goes in when every file still says what Claude
 * read. Otherwise the draft is taken away again, so nothing is half done.
 */
export async function makeDraft(system: { id: string; folder: string }, { title, files }: ChatProposal): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!files.length || !files.every(f => allowed(f.path))) return { ok: false, error: 'This suggestion changes files that only a person may change, so Atlas didn’t use it.' }
  const draft = await window.api.drafts.create(system.folder, title.slice(0, 60))
  if (!draft.ok || !draft.branch || !draft.folder) return { ok: false, error: `Couldn’t create the draft. ${draft.error ?? ''}` }

  for (const { path, before, after } of files) {
    const at = `${draft.folder}/${path}`
    const r: { ok: boolean; error?: string } = before === null ? await window.api.fs.createFile(at, after) : await window.api.fs.writeFile(at, after, before)
    if (r.ok) continue
    await window.api.git.discard(draft.folder)
    await window.api.git.deleteBranch(system.folder, draft.branch)
    return { ok: false, error: r.error && before !== null ? r.error : `${path} changed after Claude read it. Ask again, and Claude will start from the newest version.` }
  }
  registerDraft(system.id, draft.branch, title)
  showDraft(system.id, draft.branch)
  return { ok: true }
}
