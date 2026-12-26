import Button from '../components/Button'
import type { useVersion } from './usePlanDraft'

/** Says which version the page shows when someone has drafts of it, and takes them to the other one or the editor. */
export function DraftBar({ version: { current, drafts, published, show }, onEditor }: { version: Omit<ReturnType<typeof useVersion>, 'shown'>; onEditor: () => void }) {
  if (!drafts.length) return null
  const many = drafts.length > 1
  if (!current) return (
    <section className="plan-draft-bar" aria-label="Your draft">
      <p><b>You’re viewing the Live Version.</b> You have {many ? `${drafts.length} open drafts. The newest is` : 'an open draft,'} “{drafts[0].title}”.</p>
      <Button variant="primary" onClick={() => show(drafts[0].branch)}>View your draft</Button>
    </section>
  )
  const { item } = current
  return (
    <section className="plan-draft-bar" aria-label="Your draft">
      <p>
        <b>{many ? `You have ${drafts.length} open drafts, and you’re viewing “${current.title}”.` : `You have an open draft, “${current.title}”, and you’re viewing it.`}</b>{' '}
        {item?.number === undefined ? 'Only you can see it until you send it for approval.'
          : item.state === 'changes' ? 'Someone asked for changes. Make them in the editor, then send it again.'
          : item.waitingOn.length ? `It’s waiting for ${item.waitingOn.join(' and ')} to approve it.` : 'It’s sent for approval.'}
      </p>
      {published && <Button variant="ghost" onClick={() => show(null)}>See the Live Version</Button>}
      <Button variant="primary" onClick={onEditor}>Open in the editor</Button>
    </section>
  )
}
