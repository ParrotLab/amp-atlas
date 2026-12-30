import type { ReactNode } from 'react'
import Button from '../components/Button'
import type { useVersion } from './usePlanDraft'

/** Says which version the page shows when someone has drafts of it. On their own draft, it's also where they push it. */
export function DraftBar({ version: { current, drafts, published, show }, onEditor, push }: { version: Omit<ReturnType<typeof useVersion>, 'shown'>; onEditor: () => void; push: ReactNode }) {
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
    <section className="plan-draft-bar editing" aria-label="Your draft">
      <p>
        <b>{many ? `You’re editing “${current.title}”, one of your ${drafts.length} drafts.` : `You’re editing “${current.title}”.`}</b>{' '}
        {item?.number === undefined ? 'Every change is saved as you go, and only you see it until you push.'
          : item.state === 'changes' ? 'Someone asked for changes. Make them, then push again.'
          : item.waitingOn.length ? `It’s waiting for ${item.waitingOn.join(' and ')} to approve it. You can keep making changes and push those too.` : 'It’s sent for approval. You can keep making changes and push those too.'}
      </p>
      {published && <Button variant="ghost" onClick={() => show(null)}>See the Live Version</Button>}
      <Button variant="outline" title="The full editor, with every file in this system" onClick={onEditor}>Open in the editor</Button>
      {push}
    </section>
  )
}
