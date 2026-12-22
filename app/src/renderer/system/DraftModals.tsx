import ConfirmSwitchModal from '../components/ConfirmSwitchModal'
import ConflictModal from '../components/ConflictModal'
import MoveChangesModal from '../components/MoveChangesModal'
import NewDraftModal from '../components/NewDraftModal'
import PublishConfirmModal from '../components/PublishConfirmModal'
import PublishModal from '../components/PublishModal'
import { useNewLook } from '../utils/newLook'
import type { System } from '../../shared/system/readSystem'
import SubmitDialog from './SubmitDialog'
import { humanize } from '../utils/draftName'
import type { DraftActions } from './useDraftActions'
import type { DraftStatus } from './useDraftStatus'
import type { ReviewActions } from './useReviewActions'

export type DraftDialog = 'new-draft' | 'move-changes' | 'submit' | 'publish'

interface DraftModalsProps {
  open: DraftDialog | null
  onClose: () => void
  rootPath: string
  status: DraftStatus
  drafts: DraftActions
  review: ReviewActions
  /** What the open draft holds, for calling its files by name. */
  system?: System
  draftName: string
  flush: () => Promise<void>
  onOpenFile: (path: string) => void
}

export default function DraftModals({ open, onClose, rootPath, status, drafts, review, system, draftName, flush, onOpenFile }: DraftModalsProps) {
  const { prStatus, branch, changes } = status
  const newLook = useNewLook()
  const inOpenReview = prStatus.state === 'OPEN'
  return (
    <>
      <ConfirmSwitchModal
        isOpen={drafts.isWaiting}
        onSave={() => drafts.resolvePending('save')}
        onDiscard={() => drafts.resolvePending('discard')}
        onCancel={() => drafts.resolvePending('cancel')}
      />
      <NewDraftModal isOpen={open === 'new-draft'} onClose={onClose} onCreate={drafts.create} />
      <MoveChangesModal isOpen={open === 'move-changes'} onClose={onClose} onMove={drafts.createFromChanges} />
      {newLook && open === 'submit' && (
        <SubmitDialog
          folder={rootPath}
          draftName={draftName}
          system={system}
          review={prStatus.hasPR && prStatus.state === 'OPEN' ? prStatus : undefined}
          flush={flush}
          onSubmit={review.submit}
          onOpenFile={path => { onClose(); onOpenFile(path) }}
          onClose={onClose}
        />
      )}
      <PublishModal
        isOpen={!newLook && open === 'submit'}
        onClose={onClose}
        onPublish={review.submit}
        draftName={humanize(branch)}
        modifiedCount={changes.modified.size}
        newCount={changes.added.size}
        repoPath={rootPath}
        hasPR={prStatus.hasPR}
        draft={!!prStatus.draft}
        existingTitle={prStatus.title}
        existingBody={prStatus.body}
        // On re-submit: pre-select everyone already on the review, and lock those who requested changes.
        preselectedReviewers={inOpenReview ? prStatus.reviewers : undefined}
        lockedReviewers={inOpenReview ? prStatus.changesRequestedBy : undefined}
      />
      <PublishConfirmModal
        isOpen={open === 'publish'}
        itemName={prStatus.title ?? humanize(branch)}
        withoutApproval={prStatus.reviewState !== 'approved'}
        reviews={prStatus.reviewDetails}
        onConfirm={review.publishApproved}
        onSeeItLive={onClose}
        onClose={onClose}
      />
      <ConflictModal
        isOpen={!!review.conflict}
        files={review.conflict?.files ?? []}
        prUrl={review.conflict?.prUrl}
        onClose={review.dismissConflict}
      />
    </>
  )
}
