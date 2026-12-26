import MoveChangesModal from '../components/MoveChangesModal'
import PublishConfirmModal from '../components/PublishConfirmModal'
import type { System } from '../../shared/system/readSystem'
import StartWork from '../start/StartWork'
import SubmitDialog from './SubmitDialog'
import { humanize } from '../utils/draftName'
import { withProject } from '../utils/draftProject'
import { getDraft } from '../utils/draftStore'
import type { DraftActions } from './useDraftActions'
import type { DraftStatus } from './useDraftStatus'
import type { ReviewActions } from './useReviewActions'

export type DraftDialog = 'new-draft' | 'move-changes' | 'submit' | 'publish'

interface DraftModalsProps {
  open: DraftDialog | null
  onClose: () => void
  /** The system itself, with the folder of its Live Version. */
  home: { id: string; name: string; folder: string }
  /** The published file that's open. */
  file?: { path: string; name: string }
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

export default function DraftModals({ open, onClose, home, file, rootPath, status, drafts, review, system, draftName, flush, onOpenFile }: DraftModalsProps) {
  const { prStatus, branch } = status
  return (
    <>
      {open === 'new-draft' && <StartWork systems={[home]} about={file && `You’ll keep reading ${file.name}, on your own private copy. Nobody else sees a change until it’s approved.`} onCreate={(_, name) => drafts.create(name)} onClose={onClose} />}
      <MoveChangesModal isOpen={open === 'move-changes'} onClose={onClose} onMove={drafts.createFromChanges} />
      {open === 'submit' && (
        <SubmitDialog
          folder={rootPath}
          draftName={draftName}
          system={system}
          review={prStatus.hasPR && prStatus.state === 'OPEN' ? prStatus : undefined}
          flush={flush}
          onSubmit={(title, description, reviewers) => review.submit(title, withProject(description, getDraft(home.id, branch)?.project), reviewers)}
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
