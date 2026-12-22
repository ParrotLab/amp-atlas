import ConfirmSwitchModal from '../components/ConfirmSwitchModal'
import ConflictModal from '../components/ConflictModal'
import MoveChangesModal from '../components/MoveChangesModal'
import NewDraftModal from '../components/NewDraftModal'
import PublishConfirmModal from '../components/PublishConfirmModal'
import PublishModal from '../components/PublishModal'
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
}

export default function DraftModals({ open, onClose, rootPath, status, drafts, review }: DraftModalsProps) {
  const { prStatus, branch, changes } = status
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
      <PublishModal
        isOpen={open === 'submit'}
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
