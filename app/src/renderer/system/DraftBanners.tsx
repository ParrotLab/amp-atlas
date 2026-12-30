import { useEffect, useState } from 'react'
import { CloseIcon } from '../components/SystemIcons'
import { nameList, type Waiting } from './useLiveUpdate'

interface DraftBannersProps {
  /** This draft is already part of the Live Version. */
  published: boolean
  /** The Live Version was edited directly, outside a draft. */
  liveEdited: boolean
  /** Newer published changes that can't come in by themselves. */
  waiting?: Waiting
  onSave?: () => void
  onChoose?: () => void
  onGoLive: () => void
  onMoveChanges: () => void
}

export default function DraftBanners({ published, liveEdited, waiting, onSave, onChoose, onGoLive, onMoveChanges }: DraftBannersProps) {
  const [dismissed, setDismissed] = useState(false)
  // Show the banner again if the user edits Live again after dismissing.
  useEffect(() => { if (!liveEdited) setDismissed(false) }, [liveEdited])

  return (
    <>
      {published && (
        <div className="draft-banner published">
          <span>✓ This draft has been <strong>published</strong> — it’s now part of the Live Version, so you can’t edit it here any more. To change something, start a new draft.</span>
          <button onClick={onGoLive}>Go to the Live Version →</button>
        </div>
      )}
      {waiting?.for === 'choice' && (
        <div className="draft-banner waiting">
          <span><strong>{nameList(waiting.by)}</strong> changed the same part you did and published it. Your draft is safe.</span>
          <button onClick={onChoose}>Choose what to keep</button>
        </div>
      )}
      {waiting?.for === 'save' && (
        <div className="draft-banner waiting">
          <span>There are newer published changes in a file you’re editing. Save your draft to bring them in.</span>
          <button onClick={onSave}>Save</button>
        </div>
      )}
      {liveEdited && !dismissed && (
        <div className="draft-banner live-edited">
          You've edited the Live Version directly —{' '}
          <button className="draft-banner-link" onClick={onMoveChanges}>move these changes into a draft</button>{' '}
          to save and publish them safely.
          <button className="draft-banner-dismiss" onClick={() => setDismissed(true)} aria-label="Dismiss">
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </>
  )
}
