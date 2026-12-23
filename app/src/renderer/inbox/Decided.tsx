import type { InboxItemDetail } from '../../shared/api/types'
import { useProfile } from '../hooks/useProfile'
import Pill from '../ui/Pill'
import { ago } from '../utils/clock'
import { endOf, whoDid } from './kinds'

/** Who decided, what they said, and what came of it. Nothing while it's still open and nobody has spoken. */
export default function Decided({ item }: { item: InboxItemDetail }) {
  const me = useProfile().login
  const ended = endOf(item)
  const who = whoDid(item, me)
  if (!who && !ended && !item.result) return null
  return (
    <div className="callout" aria-label="What was decided">
      <p className="decided-line">{ended && <Pill tone={ended.tone}>{ended.label}</Pill>}{who && <span><b>{who}</b> {ago(item.decision!.at)}</span>}</p>
      {item.decision?.text && <blockquote>{item.decision.text}</blockquote>}
      {item.result && <p>{item.result}</p>}
    </div>
  )
}
