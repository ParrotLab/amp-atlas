import { useState } from 'react'
import Button from '../components/Button'
import type { OpenDraft } from './usePlanDraft'

interface Props {
  open: OpenDraft[]
  /** Nothing is going on with it anymore, so a new draft isn't the first thing to offer. */
  quiet?: boolean
  onOpen: (branch: string) => void
  onStart: () => void
}

/** The one way to change what's on the page: go on in the draft that's open, or start one. */
export function DraftButton({ open, quiet, onOpen, onStart }: Props) {
  const [choosing, setChoosing] = useState(false)
  const pick = (then: () => void) => { setChoosing(false); then() }
  if (!open.length) return <Button variant={quiet ? 'outline' : 'primary'} onClick={onStart}>Start a draft</Button>
  return (
    <span className="plan-pick plan-draft-pick" onKeyDown={e => { if (e.key === 'Escape') setChoosing(false) }}>
      <Button variant="primary" onClick={() => { if (open.length === 1) onOpen(open[0].branch); else setChoosing(c => !c) }}>Edit in draft</Button>
      {choosing && (
        <>
          <span className="plan-pick-away" onClick={() => setChoosing(false)} />
          <span className="plan-pick-menu" role="group" aria-label="Your drafts">
            {open.map(d => <button key={d.branch} type="button" onClick={() => pick(() => onOpen(d.branch))}><span>{d.title}</span></button>)}
            <button type="button" onClick={() => pick(onStart)}><span>Start another draft</span></button>
          </span>
        </>
      )}
    </span>
  )
}

/** Says that the page shows a draft, whose it is, and what to do with it next. */
export function DraftBar({ draft, published, onLive, onEditor, onSend }: { draft: OpenDraft; published: boolean; onLive: () => void; onEditor: () => void; onSend: () => void }) {
  const sent = draft.item?.number !== undefined
  const waitingOn = draft.item?.waitingOn ?? []
  return (
    <section className="plan-draft-bar" aria-label="Your draft">
      <p>
        <b>You’re in your draft “{draft.title}”.</b>{' '}
        {!sent ? 'Only you can see these changes. Everyone else sees them once they’re approved.'
          : draft.item!.state === 'changes' ? 'Someone asked for changes. Make them here, then send it again from the editor.'
          : waitingOn.length ? `It’s waiting for ${waitingOn.join(' and ')} to approve it.` : 'It’s sent for approval.'}
      </p>
      {published && <Button variant="ghost" onClick={onLive}>See the Live Version</Button>}
      <Button variant="outline" onClick={onEditor}>Open in the editor</Button>
      {!sent && <Button variant="primary" onClick={onSend}>Send for approval</Button>}
    </section>
  )
}
