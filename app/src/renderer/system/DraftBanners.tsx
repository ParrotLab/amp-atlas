import { useEffect, useState } from 'react'
import { CloseIcon } from '../components/SystemIcons'

interface DraftBannersProps {
  /** This draft is already part of the Live Version. */
  published: boolean
  /** The Live Version was edited directly, outside a draft. */
  liveEdited: boolean
  onGoLive: () => void
  onMoveChanges: () => void
}

export default function DraftBanners({ published, liveEdited, onGoLive, onMoveChanges }: DraftBannersProps) {
  const [dismissed, setDismissed] = useState(false)
  // Show the banner again if the user edits Live again after dismissing.
  useEffect(() => { if (!liveEdited) setDismissed(false) }, [liveEdited])

  return (
    <>
      {published && (
        <div className="draft-banner published">
          <span>✓ This draft has been <strong>published</strong> — it’s now part of the Live Version.</span>
          <button onClick={onGoLive}>Go to the Live Version →</button>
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
