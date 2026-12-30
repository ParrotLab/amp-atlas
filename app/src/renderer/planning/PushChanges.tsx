import { useState } from 'react'
import type { SubmitCheck } from '../../shared/drafts/submitCheck'
import Button from '../components/Button'
import Modal from '../components/Modal'
import { useToast } from '../components/Toast'
import { useCompanyNow } from '../hooks/useCompany'
import type { OpenSystem } from '../hooks/useEverySystem'
import { workChanged } from '../hooks/useWork'
import SubmitDialog from '../system/SubmitDialog'
import type { PrStatus } from '../system/useDraftStatus'
import { logCrumb } from '../utils/breadcrumb'
import { removeDraft } from '../utils/draftStore'
import { rememberDraft, rememberedDraft } from '../utils/openVersion'
import { nameOf, summarize } from '../utils/submitDraft'
import { canPush, isWork } from './pushWork'
import type { OpenDraft, PlanDraft } from './usePlanDraft'

interface Props {
  system: OpenSystem
  current: OpenDraft
  draft: PlanDraft
  /** Read the Live Version again, and stop showing the draft. */
  onPublished: () => Promise<void>
  /** Two people changed the same part, or a file needs a look. */
  onEditor: (path?: string) => void
}

/** GitHub names this many changed files at once. With more, Atlas can't see them all, so someone looks first. */
const GITHUB_LISTS = 100

type Sent = { ok: true } | { ok: false; error: string; editor?: boolean }

/** Send a draft to GitHub for review, or add to the review it has. */
async function send(folder: string, title: string, description: string, reviewers: string[], review?: PrStatus): Promise<Sent> {
  const update = await window.api.git.updateFromLive(folder)
  if (!update.ok) return { ok: false, error: 'Someone else changed the same part and published it. Open your draft in the editor to choose what to keep.', editor: true }
  const sent = await window.api.git.publish(folder)
  if (!sent.ok) return { ok: false, error: sent.error ?? 'Atlas couldn’t send your changes. Check your connection and try again.' }
  const r = review?.number ? await window.api.git.updatePR(folder, review.number, title, description, reviewers) : await window.api.git.createPR(folder, title, description, reviewers)
  if (!r.ok) return { ok: false, error: r.error ?? 'Atlas couldn’t send your changes. Try again.' }
  if (review?.draft && review.number) {
    const ready = await window.api.git.markPrReady(folder, review.number)
    if (!ready.ok) return { ok: false, error: ready.error ?? 'Atlas couldn’t send your changes. Try again.' }
  }
  return { ok: true }
}

const reviewOf = async (folder: string): Promise<PrStatus | undefined> => {
  const r = await window.api.git.prStatus(folder)
  return r.hasPR && r.pr?.state === 'OPEN' ? { hasPR: true, ...r.pr } : undefined
}

/** GitHub lets some admins publish without an approval. For everyone else who may, the company's server does it. */
async function publish(system: OpenSystem, folder: string, { number, canSkipApproval }: PrStatus): Promise<{ ok: boolean; error?: string }> {
  if (canSkipApproval) return window.api.git.mergePR(folder, number!)
  if (!system.companyId) return { ok: false, error: 'Someone has to review them first.' }
  const { ok, version, error } = await window.api.git.versionToPublish(folder, number!)
  if (!ok || !version) return { ok: false, error }
  const answer = await window.api.server.ask('publishWork', system.companyId, number!, version)
  // An older server doesn't know how to do this yet.
  return answer.ok ? { ok: true } : { ok: false, error: answer.reason === 'not_found' ? 'Your company’s server can’t publish them yet, so someone has to review them.' : answer.error }
}

/** The button that puts what someone changed on a Planning page in front of everyone. It asks for an approval when one is needed. */
export default function PushChanges({ system, current: { branch, title, from: { folder } }, draft, onPublished, onEditor }: Props) {
  const role = useCompanyNow()?.membership.person.role ?? 'user'
  const { showToast } = useToast()
  const [doing, setDoing] = useState('')
  const [asking, setAsking] = useState<{ review: PrStatus | undefined } | null>(null)
  /** A review nobody has finished, when someone who could publish without it pushes. */
  const [waiting, setWaiting] = useState<PrStatus | null>(null)

  const failed = ({ error, editor }: { error: string; editor?: boolean }) =>
    showToast(error, editor ? { label: 'Open the editor', onClick: () => onEditor() } : undefined)

  /** Why the check says this can't go anywhere yet. */
  const stopper = ({ found, checks }: SubmitCheck): { file: string; message: string } | null => {
    const key = found.find(t => t.level === 'key')
    if (key) return { file: key.file, message: `${nameOf(key.file, system.contents)} has ${key.what} in it. Take it out first.` }
    const unready = checks.find(c => c.blocks && c.problems.length)?.problems[0]
    return unready ? { file: unready.file, message: unready.message } : null
  }

  const askForReview = async () => {
    setDoing('Checking…')
    try {
      await draft.settle()
      setAsking({ review: await reviewOf(folder) })
    } finally { setDoing('') }
  }

  const push = async (anyway = false) => {
    setDoing('Checking…')
    try {
      await draft.settle()
      const { check, error } = await window.api.system.submitCheck(folder)
      if (!check) { failed({ error: error ?? 'Atlas couldn’t look over your changes. Try again.' }); return }
      if (!check.files.length) { showToast('There’s nothing to push yet. Change something first.'); return }
      const stop = stopper(check)
      if (stop) { showToast(stop.message, { label: 'Open the file', onClick: () => onEditor(stop.file) }); return }
      const review = await reviewOf(folder)
      // Someone who asked for changes gets to see them first.
      if (review?.reviewState === 'changes_requested' || !canPush(role, check.files.map(f => f.path), check.plan)) { setAsking({ review }); return }
      // They asked someone to look, so publishing before the answer should be on purpose.
      if (review && !review.draft && review.reviewState !== 'approved' && !anyway) { setWaiting(review); return }

      setDoing('Pushing…')
      const sent = await send(folder, review?.title ?? title, review?.body || summarize(check.files, system.contents), [], review)
      if (!sent.ok) { failed(sent); return }
      const now = await reviewOf(folder)
      const files = now?.number ? await window.api.git.prDiff(folder, now.number) : null
      // What GitHub has is what gets published, so that's what has to be only work files.
      if (!now?.number || !files?.ok || !files.files.length || files.files.length >= GITHUB_LISTS || !files.files.every(isWork)) {
        setAsking({ review: now })
        return
      }
      const merged = await publish(system, folder, now)
      if (!merged.ok) { failed({ error: `Your changes are sent, but they aren’t published yet. ${merged.error ?? ''}`.trim() }); return }
      logCrumb('pushed changes from a Planning page')
      await window.api.git.deleteBranch(system.folder, branch).catch(() => null)
      if (rememberedDraft(system.id) === branch) rememberDraft(system.id, null)
      removeDraft(system.id, branch)
      await window.api.git.refreshMain(system.folder).catch(() => null)
      await onPublished()
      workChanged()
      showToast('Published. Everyone sees your changes now.')
    } finally { setDoing('') }
  }

  const submit = async (as: string, description: string, reviewers: string[]): Promise<boolean> => {
    await draft.settle()
    const sent = await send(folder, as, description, reviewers, asking?.review)
    if (!sent.ok) { failed(sent); return false }
    logCrumb('sent changes from a Planning page for review')
    workChanged()
    return true
  }

  return (
    <>
      {role !== 'user' && <Button variant="outline" disabled={!!doing} title="Someone looks at your changes before they’re published" onClick={() => void askForReview()}>Ask for a review</Button>}
      <Button variant="primary" disabled={!!doing} onClick={() => void push()}>{doing || 'Push your changes'}</Button>
      {waiting && (
        <Modal
          isOpen onClose={() => setWaiting(null)} maxWidth={460} title="This is still in review"
          footer={<>
            <Button variant="ghost" onClick={() => setWaiting(null)}>Cancel</Button>
            <Button variant="outline" onClick={() => { setWaiting(null); void push(true) }}>Publish without an answer</Button>
            <Button variant="primary" onClick={() => { setAsking({ review: waiting }); setWaiting(null) }}>Add to the review</Button>
          </>}
        >
          <p>Nobody has approved it yet. You can add your new changes to the review, or publish everything now.</p>
        </Modal>
      )}
      {asking && (
        <SubmitDialog
          folder={folder} draftName={title} system={system.contents} review={asking.review} flush={draft.settle}
          onSubmit={submit} onOpenFile={path => { setAsking(null); onEditor(path) }} onClose={() => setAsking(null)}
        />
      )}
    </>
  )
}
