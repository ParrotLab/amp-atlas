import type { ReactNode } from 'react'
import type { InboxAction, InboxItem, InboxType } from '../../shared/api/types'
import { CheckIcon, DocIcon, MailIcon } from '../components/SystemIcons'
import { AgentShape } from '../ui/Shapes'
import type { PillTone } from '../ui/Pill'

const Line = ({ children }: { children: ReactNode }) => (
  <svg width="18" height="18" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
)
const QuestionIcon = () => <Line><circle cx="10" cy="10" r="7.5" /><path d="M8 8a2 2 0 113 1.8c-.6.4-1 .8-1 1.6M10 13.8v.1" /></Line>
const HandOverIcon = () => <Line><path d="M3 10h9M9 6.5L12.5 10 9 13.5M16.5 4.5v11" /></Line>

/** The order is the one people see in the filter. */
export const KINDS: Record<InboxType, { label: string; tone: PillTone; icon: ReactNode }> = {
  approve_action: { label: 'Approve action', tone: 'gate', icon: <CheckIcon size={18} /> },
  needs_input: { label: 'Question', tone: 'info', icon: <QuestionIcon /> },
  take_action: { label: 'Yours to do', tone: 'neutral', icon: <HandOverIcon /> },
  review_draft: { label: 'Review draft', tone: 'brand', icon: <DocIcon size={18} /> },
  agent_issue: { label: 'Agent issue', tone: 'bad', icon: <AgentShape state="failed" size={18} /> },
  notice: { label: 'FYI', tone: 'neutral', icon: <MailIcon size={18} /> },
}

/** One line in the inbox list: something from the server, or a draft Atlas found by itself. */
export interface Entry {
  id: string
  type: InboxType
  title: string
  /** Where it's from, such as “Kitchen › Baking · oven-agent”. */
  from: string
  system: string | null
  at: string
  dueAt: string | null
  /** Left out when nobody keeps track of it. */
  read?: boolean
  /** How it ended, for things that are done. */
  ended: { label: string; tone: PillTone } | null
}

const DID: Record<InboxAction, string> = {
  publish: 'published this', approve: 'approved this', send_back: 'sent this back', reject: 'sent this back', answer: 'answered', done: 'did this',
  cannot: 'couldn’t do this', fix: 'sent a fix', run_again: 'restarted it', complete: 'marked the run as complete', pause_agent: 'paused the agent', resolve: 'closed this', mark_read: 'marked this done',
}

/** Who decided and what, such as “Riley approved this”. */
export const whoDid = ({ decision }: Pick<InboxItem, 'decision'>, me: string): string | null =>
  decision && `${decision.by.login.toLowerCase() === me.toLowerCase() ? 'You' : decision.by.name} ${DID[decision.action]}`

const ANSWERED: Partial<Record<InboxAction, string>> = { publish: 'Published', approve: 'Approved', send_back: 'Sent back', reject: 'Sent back', answer: 'Answered', cannot: 'Couldn’t be done' }

/** “Approved” and “done” are different: an approved action is only done once it worked. */
export function endOf({ type, status, decision }: InboxItem): Entry['ended'] {
  if (type === 'notice' || status === 'open') return null
  if (status === 'failed') return { label: decision?.action === 'cannot' ? 'Couldn’t be done' : 'Didn’t work', tone: 'bad' }
  if (status === 'decided') return { label: `${(decision && ANSWERED[decision.action]) ?? 'Answered'}, still going`, tone: 'info' }
  if (status === 'cancelled') return { label: decision?.action === 'reject' ? 'Sent back' : 'Cancelled', tone: 'neutral' }
  return { label: 'Done', tone: 'good' }
}

/** What `e` does. Anything that isn't here needs a real answer first. */
export const QUICK: Partial<Record<InboxType, InboxAction>> = { notice: 'mark_read', take_action: 'done', agent_issue: 'resolve' }
