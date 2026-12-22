import MoveChangesModal from '../components/MoveChangesModal'
import NewDraftModal from '../components/NewDraftModal'
import PublishConfirmModal from '../components/PublishConfirmModal'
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
  const { prStatus, branch } = status
  return (
    <>
      <NewDraftModal isOpen={open === 'new-draft'} onClose={onClose} onCreate={drafts.create} />
      <MoveChangesModal isOpen={open === 'move-changes'} onClose={onClose} onMove={drafts.createFromChanges} />
      {open === 'submit' && (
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
      <PublishConfirmModal
        isOpen={open === 'publish'}
        itemName={prStatus.title ?? humanize(branch)}
        withoutApproval={prStatus.reviewState !== 'approved'}
        reviews={prStatus.reviewDetails}
        onConfirm={review.publishApproved}
        onSeeItLive={onClose}
        onClose={onClose}
      />
    </>
  )
}
